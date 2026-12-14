import { db, type DownloadMeta } from '@/services/db/database';
import type { ProgressSnapshot } from './progress';
// Leaf imports (no cycle): folderVault depends only on `database`.
import { readFolderGgufFiles, saveBlobToLinkedFolder } from '@/services/ai/folderVault';

export const RESUMABLE_CHUNK_SIZE = 2 * 1024 * 1024; // 2 MiB per chunk
const MIN_RESUMABLE_BYTES = 512 * 1024; // 512 KiB threshold
export const RESUMABLE_CHANNEL_NAME = 'lowend-ai-resumable-dl';

export interface ResumableProgressEvent {
  url: string;
  fileName: string;
  loadedBytes: number;
  totalBytes: number;
  resumedFromBytes: number;
  speedMBps?: number;
  etaSeconds?: number;
}

export function resumableEventToSnapshot(ev: ResumableProgressEvent): ProgressSnapshot {
  const pct = ev.totalBytes > 0 ? Math.min(100, Math.round((ev.loadedBytes / ev.totalBytes) * 100)) : 0;
  const loadedMB = ev.loadedBytes / (1024 * 1024);
  const totalMB = ev.totalBytes / (1024 * 1024);
  const remainingMB = Math.max(0, totalMB - loadedMB);
  const resumedMB = ev.resumedFromBytes / (1024 * 1024);
  const phaseLabel =
    ev.resumedFromBytes > 0
      ? `Resuming ${ev.fileName} from ${resumedMB.toFixed(1)} MB (${pct}%)`
      : `Downloading ${ev.fileName} (${pct}%)`;

  return {
    percent: pct,
    remainingPercent: Math.max(0, 100 - pct),
    loadedMB,
    totalMB,
    remainingMB,
    speedMBps: ev.speedMBps,
    etaSeconds: ev.etaSeconds,
    phaseLabel,
  };
}

function broadcastResumableProgress(ev: ResumableProgressEvent | { type: 'cleared' }) {
  try {
    if (typeof BroadcastChannel !== 'undefined') {
      const ch = new BroadcastChannel(RESUMABLE_CHANNEL_NAME);
      ch.postMessage(ev);
      ch.close();
    }
  } catch {
    // Ignore BroadcastChannel unavailability in restricted sandboxes
  }
}

export interface InstallResumableFetchOptions {
  onProgress?: (event: ResumableProgressEvent) => void;
}

const WEIGHT_EXTENSIONS = [
  '.onnx',
  '.onnx_data',
  '.bin',
  '.wasm',
  '.safetensors',
  '.gguf',
  '.ot',
  '.pt',
];

function extractFileName(url: string): string {
  try {
    const clean = url.split('?')[0].split('#')[0];
    const parts = clean.split('/');
    return parts[parts.length - 1] || url;
  } catch {
    return url;
  }
}

export function isResumableModelUrl(url: string, init?: RequestInit): boolean {
  const method = (init?.method ?? 'GET').toUpperCase();
  if (method !== 'GET') return false;
  if (!url.startsWith('http://') && !url.startsWith('https://')) return false;

  // Never intercept local dev / PHP API / explicit Range requests
  const lower = url.toLowerCase();
  if (
    lower.includes('127.0.0.1') ||
    lower.includes('localhost') ||
    lower.includes('php-api/')
  ) {
    return false;
  }
  const existingHeaders = new Headers(init?.headers);
  if (existingHeaders.has('Range')) return false;

  const pathOnly = lower.split('?')[0];
  if (WEIGHT_EXTENSIONS.some((ext) => pathOnly.endsWith(ext))) {
    return true;
  }
  return pathOnly.includes('params_shard_') || pathOnly.includes('ndarray-cache');
}

function parseContentRangeTotal(contentRange: string | null): number | null {
  if (!contentRange) return null;
  const slashIdx = contentRange.lastIndexOf('/');
  if (slashIdx === -1) return null;
  const totalStr = contentRange.slice(slashIdx + 1).trim();
  if (totalStr === '*') return null;
  const total = Number.parseInt(totalStr, 10);
  return Number.isFinite(total) && total > 0 ? total : null;
}

function chunkByteSize(totalBytes: number, chunkIndex: number, chunkSize: number): number {
  const start = chunkIndex * chunkSize;
  const end = Math.min(totalBytes - 1, start + chunkSize - 1);
  return Math.max(0, end - start + 1);
}

async function fetchSingleRangeChunk(
  origFetch: typeof fetch,
  url: string,
  start: number,
  end: number,
  init?: RequestInit,
): Promise<{ buffer: ArrayBuffer; headers: Headers; status: number }> {
  const headers = new Headers(init?.headers);
  headers.set('Range', `bytes=${start}-${end}`);

  const response = await origFetch(url, {
    ...init,
    headers,
    redirect: 'follow',
  });

  if (!response.ok && response.status !== 206) {
    throw new Error(`HTTP ${response.status} ${response.statusText} while fetching range ${start}-${end}`);
  }

  const buffer = await response.arrayBuffer();
  return { buffer, headers: response.headers, status: response.status };
}

async function clearUrlChunks(url: string): Promise<void> {
  await db.downloadChunks.where('url').equals(url).delete();
  await db.downloadMeta.delete(url);
}

/**
 * Wraps `fetch` with persistent IndexedDB HTTP Range resumption for large model files.
 * If a download is aborted or fails mid-transfer, already-fetched 2 MiB slices remain
 * safely in IndexedDB so the next attempt picks up directly from the saved byte offset.
 */
export function createResumableFetch(
  origFetch: typeof fetch,
  options?: InstallResumableFetchOptions,
): typeof fetch {
  const inFlight = new Map<string, Promise<Response>>();

  return async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const url =
      typeof input === 'string'
        ? input
        : input instanceof URL
          ? input.toString()
          : input.url;

    if (!isResumableModelUrl(url, init)) {
      return origFetch(input, init);
    }

    // Only deduplicate concurrent identical fetches if not carrying custom AbortSignal
    if (!init?.signal && inFlight.has(url)) {
      const shared = await inFlight.get(url)!;
      return shared.clone();
    }

    const run = async (): Promise<Response> => {
      const fileName = extractFileName(url);
      let existingMeta = await db.downloadMeta.get(url);

      // Probe first byte to discover total size, Range support, and detect upstream file changes
      let probeHeaders: Headers;
      let totalBytes: number;
      let firstByteBuffer: ArrayBuffer | null = null;

      try {
        const probe = await fetchSingleRangeChunk(origFetch, url, 0, 0, init);
        probeHeaders = probe.headers;

        if (probe.status === 200) {
          // Server ignored Range header and sent the whole resource in one go
          return new Response(probe.buffer, {
            status: 200,
            statusText: 'OK',
            headers: probe.headers,
          });
        }

        const parsedTotal = parseContentRangeTotal(probe.headers.get('Content-Range'));
        if (!parsedTotal || parsedTotal < MIN_RESUMABLE_BYTES) {
          return origFetch(input, init);
        }
        totalBytes = parsedTotal;
        firstByteBuffer = probe.buffer;
      } catch (err) {
        if ((err as Error)?.name === 'AbortError') {
          throw err;
        }
        // Fallback to native fetch if CORS/Range probe fails for an unexpected mirror
        return origFetch(input, init);
      }

      const upstreamEtag = probeHeaders.get('ETag') ?? undefined;
      const contentType = probeHeaders.get('Content-Type') ?? 'application/octet-stream';

      if (
        existingMeta &&
        (existingMeta.totalBytes !== totalBytes ||
          (upstreamEtag && existingMeta.etag && existingMeta.etag !== upstreamEtag))
      ) {
        await clearUrlChunks(url);
        existingMeta = undefined;
      }

      const chunkSize = existingMeta?.chunkSize ?? RESUMABLE_CHUNK_SIZE;
      const totalChunks = Math.ceil(totalBytes / chunkSize);

      // Inspect existing saved chunk indices without loading binary payloads into RAM
      const savedRows = await db.downloadChunks.where('url').equals(url).toArray();
      const savedMap = new Set<number>(savedRows.map((c) => c.chunkIndex));
      let loadedBytes = 0;
      for (const idx of savedMap) {
        if (idx >= 0 && idx < totalChunks) {
          loadedBytes += chunkByteSize(totalBytes, idx, chunkSize);
        }
      }
      const resumedFromBytes = loadedBytes;

      const meta: DownloadMeta = {
        url,
        fileName,
        totalBytes,
        loadedBytes,
        chunkSize,
        totalChunks,
        completedChunks: savedMap.size,
        contentType,
        etag: upstreamEtag,
        updatedAt: Date.now(),
      };
      await db.downloadMeta.put(meta);

      if (resumedFromBytes > 0) {
        const ev: ResumableProgressEvent = {
          url,
          fileName,
          loadedBytes,
          totalBytes,
          resumedFromBytes,
        };
        options?.onProgress?.(ev);
        broadcastResumableProgress(ev);
      }

      const startedAt = performance.now();
      let downloadedThisSession = 0;

      for (let chunkIndex = 0; chunkIndex < totalChunks; chunkIndex += 1) {
        if (init?.signal?.aborted) {
          throw new DOMException('Download aborted', 'AbortError');
        }
        if (savedMap.has(chunkIndex)) {
          continue;
        }

        const start = chunkIndex * chunkSize;
        const end = Math.min(totalBytes - 1, start + chunkSize - 1);

        let chunkData: ArrayBuffer = new ArrayBuffer(0);
        if (chunkIndex === 0 && end === 0 && firstByteBuffer) {
          chunkData = firstByteBuffer;
        } else {
          // Per-chunk retry with backoff: one flaky range response must not
          // abort a multi-hundred-MB download. AbortError stays fatal.
          let lastErr: unknown = null;
          let fetched = false;
          for (let attempt = 0; attempt < 3 && !fetched; attempt += 1) {
            try {
              if (attempt > 0) {
                await new Promise((r) => setTimeout(r, 600 * attempt));
              }
              const res = await fetchSingleRangeChunk(origFetch, url, start, end, init);
              chunkData = res.buffer;
              fetched = true;
            } catch (err) {
              if ((err as Error)?.name === 'AbortError') throw err;
              lastErr = err;
            }
          }
          if (!fetched) {
            throw lastErr instanceof Error
              ? lastErr
              : new Error(`Chunk ${chunkIndex} failed after retries`);
          }
        }

        // Persist chunk immediately so user can pause/reload/drop offline anytime
        await db.downloadChunks.put({
          id: `${url}::${chunkIndex}`,
          url,
          chunkIndex,
          data: chunkData,
        });

        savedMap.add(chunkIndex);
        loadedBytes = Math.min(totalBytes, loadedBytes + chunkData.byteLength);
        downloadedThisSession += chunkData.byteLength;

        await db.downloadMeta.put({
          ...meta,
          loadedBytes,
          completedChunks: savedMap.size,
          updatedAt: Date.now(),
        });

        const elapsedSec = Math.max(0.1, (performance.now() - startedAt) / 1000);
        const speedBytesPerSec = downloadedThisSession / elapsedSec;
        const speedMBps = speedBytesPerSec / (1024 * 1024);
        const remainingBytes = Math.max(0, totalBytes - loadedBytes);
        const etaSeconds =
          speedBytesPerSec > 1024 ? Math.ceil(remainingBytes / speedBytesPerSec) : undefined;

        const ev: ResumableProgressEvent = {
          url,
          fileName,
          loadedBytes,
          totalBytes,
          resumedFromBytes,
          speedMBps,
          etaSeconds,
        };
        options?.onProgress?.(ev);
        broadcastResumableProgress(ev);
      }

      // Assemble completed chunks in strict order into a streaming-friendly Blob
      const ordered = await db.downloadChunks.where('url').equals(url).sortBy('chunkIndex');
      const parts = ordered.map((c) => c.data);
      const blob = new Blob(parts, { type: contentType });

      // Remove temporary partial chunks now that the complete Blob is ready for CacheStorage
      await clearUrlChunks(url);

      const responseHeaders = new Headers();
      responseHeaders.set('Content-Type', contentType);
      responseHeaders.set('Content-Length', String(blob.size));
      if (upstreamEtag) {
        responseHeaders.set('ETag', upstreamEtag);
      }

      return new Response(blob, {
        status: 200,
        statusText: 'OK',
        headers: responseHeaders,
      });
    };

    const promise = run().finally(() => {
      inFlight.delete(url);
    });

    if (!init?.signal) {
      inFlight.set(url, promise);
    }

    return promise;
  };
}

/**
 * Installs resumable fetch on `globalThis.fetch` inside Web Workers (or main thread).
 */
export function installGlobalResumableFetch(options?: InstallResumableFetchOptions): typeof fetch {
  const globalAny = globalThis as typeof globalThis & { __origFetchBeforeResume?: typeof fetch };
  const orig = globalAny.__origFetchBeforeResume ?? globalThis.fetch.bind(globalThis);
  globalAny.__origFetchBeforeResume = orig;

  const wrapped = createResumableFetch(orig, options);
  globalThis.fetch = wrapped;
  return wrapped;
}

export async function listPartialDownloads(): Promise<DownloadMeta[]> {
  try {
    const rows = await db.downloadMeta.orderBy('updatedAt').reverse().toArray();
    return rows.filter((r) => r.loadedBytes > 0 && r.loadedBytes < r.totalBytes);
  } catch {
    return [];
  }
}

export async function clearPartialDownloads(url?: string): Promise<void> {
  if (url) {
    await clearUrlChunks(url);
    broadcastResumableProgress({ type: 'cleared' });
    return;
  }
  await db.downloadChunks.clear();
  await db.downloadMeta.clear();
  broadcastResumableProgress({ type: 'cleared' });
}

export const GGUF_CACHE_NAME = 'lowend-ai-gguf-v1';

export async function getCachedGgufUrls(): Promise<string[]> {
  if (typeof caches === 'undefined') return [];
  try {
    const cache = await caches.open(GGUF_CACHE_NAME);
    const reqs = await cache.keys();
    return reqs.map((r) => r.url);
  } catch {
    return [];
  }
}

export async function deleteCachedGguf(url: string): Promise<void> {
  if (typeof caches === 'undefined') return;
  try {
    const cache = await caches.open(GGUF_CACHE_NAME);
    await cache.delete(url);
  } catch {
    // Ignore cache API errors
  }
}

/**
 * Fetches a remote `.gguf` file using our HTTP Range resumable downloader,
 * caches the finished response in the browser Cache API for instant offline reloads,
 * and returns a standard `File` ready for `wllama.loadModel([file])`.
 */
export async function loadRemoteGgufWithResume(
  url: string,
  fileName: string,
  options?: {
    signal?: AbortSignal;
    onProgress?: (snap: ProgressSnapshot) => void;
  },
): Promise<File> {
  // Check linked local OS folder first if user connected a Model Vault directory
  try {
    const vault = await readFolderGgufFiles();
    const diskMatch = vault.folderFiles.find(
      (f) => f.name.toLowerCase() === fileName.toLowerCase()
    );
    if (diskMatch) {
      options?.onProgress?.({
        percent: 75,
        remainingPercent: 25,
        phaseLabel: `Loading ${fileName} from linked Local Vault folder...`,
      });
      return diskMatch.file;
    }
  } catch {
    // Continue to CacheStorage / network
  }

  if (typeof caches !== 'undefined') {
    try {
      const cache = await caches.open(GGUF_CACHE_NAME);
      const cached = await cache.match(url);
      if (cached) {
        options?.onProgress?.({
          percent: 65,
          remainingPercent: 35,
          phaseLabel: `Loading ${fileName} from offline cache...`,
        });
        const cachedBlob = await cached.blob();
        return new File([cachedBlob], fileName, { type: 'application/octet-stream' });
      }
    } catch {
      // Proceed with network resumable fetch
    }
  }

  const origFetch = globalThis.fetch.bind(globalThis);
  const fetcher = createResumableFetch(origFetch, {
    onProgress: (ev) => {
      options?.onProgress?.(resumableEventToSnapshot(ev));
    },
  });

  const response = await fetcher(url, { signal: options?.signal });
  if (!response.ok) {
    throw new Error(`HTTP ${response.status} ${response.statusText}`);
  }

  const blob = await response.blob();

  if (typeof caches !== 'undefined') {
    try {
      const cache = await caches.open(GGUF_CACHE_NAME);
      const toStore = new Response(blob, {
        status: 200,
        statusText: 'OK',
        headers: {
          'Content-Type': 'application/octet-stream',
          'Content-Length': String(blob.size),
        },
      });
      await cache.put(url, toStore);
    } catch {
      // Storage quota full for Cache API — model still works cleanly in current session
    }
  }

  // Also mirror to linked local OS folder so model persists outside browser storage
  try {
    await saveBlobToLinkedFolder(fileName, blob);
  } catch {
    // Ignore optional disk mirror errors
  }

  return new File([blob], fileName, { type: 'application/octet-stream' });
}
