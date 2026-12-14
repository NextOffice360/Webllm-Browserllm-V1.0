import { hasModelInCache } from '@mlc-ai/web-llm';
import {
  CHAT_MODELS,
  DOLPHIN_MODELS,
  resolveWebLLMModelId,
  type ChatModelKey,
} from '@/services/ai/models';
import { getCachedGgufUrls, listPartialDownloads } from '@/services/ai/resumableFetch';
import { db } from '@/services/db/database';

export interface StorageHealthInfo {
  persisted: boolean;
  usageMB: number;
  quotaMB: number;
  usedPercent: number;
  isLikelyIncognito: boolean;
}

export interface FolderGgufFile {
  name: string;
  sizeBytes: number;
  file: File;
}

export interface VaultInventory {
  cachedWebLLMKeys: ChatModelKey[];
  cachedOnnxKeys: ChatModelKey[];
  cachedGgufUrls: string[];
  partialCount: number;
  linkedFolderName: string | null;
  folderPermissionNeeded: boolean;
  folderFiles: FolderGgufFile[];
  opfsSupported: boolean;
  opfsEntries: string[];
  storage: StorageHealthInfo;
}

const VAULT_HANDLE_KEY = 'primary-models-vault';

interface WindowWithDirectoryPicker extends Window {
  showDirectoryPicker?: (opts?: { mode?: 'read' | 'readwrite' }) => Promise<FileSystemDirectoryHandle>;
}

interface PermissionHandle extends FileSystemDirectoryHandle {
  queryPermission?: (desc: { mode: 'read' | 'readwrite' }) => Promise<'granted' | 'denied' | 'prompt'>;
  requestPermission?: (desc: { mode: 'read' | 'readwrite' }) => Promise<'granted' | 'denied' | 'prompt'>;
}

export function isFolderVaultSupported(): boolean {
  return typeof window !== 'undefined' && typeof (window as WindowWithDirectoryPicker).showDirectoryPicker === 'function';
}

export async function getStorageHealthInfo(): Promise<StorageHealthInfo> {
  let persisted = false;
  let usageMB = 0;
  let quotaMB = 0;
  let usedPercent = 0;

  try {
    if (navigator.storage?.persisted) {
      persisted = await navigator.storage.persisted();
      if (!persisted && navigator.storage.persist) {
        persisted = await navigator.storage.persist().catch(() => false);
      }
    }
    if (navigator.storage?.estimate) {
      const est = await navigator.storage.estimate();
      usageMB = Math.round((est.usage ?? 0) / (1024 * 1024));
      quotaMB = Math.round((est.quota ?? 0) / (1024 * 1024));
      usedPercent = quotaMB > 0 ? Math.min(100, Math.round((usageMB / quotaMB) * 100)) : 0;
    }
  } catch {
    // Ignore storage estimate restrictions
  }

  // Chromium Incognito caps temporary storage quota dramatically (usually <= 10-30 GB or small ratio and refuses persist())
  const isLikelyIncognito = !persisted && quotaMB > 0 && quotaMB < 12000 && typeof caches !== 'undefined';

  return { persisted, usageMB, quotaMB, usedPercent, isLikelyIncognito };
}

export async function linkModelVaultFolder(): Promise<{ ok: boolean; name?: string; error?: string }> {
  const w = window as WindowWithDirectoryPicker;
  if (!w.showDirectoryPicker) {
    return {
      ok: false,
      error: 'Folder linking requires Chrome or Edge desktop/Android (File System Access API).',
    };
  }
  try {
    const handle = await w.showDirectoryPicker({ mode: 'readwrite' });
    await db.folderHandles.put({
      id: VAULT_HANDLE_KEY,
      name: handle.name,
      handle,
      updatedAt: Date.now(),
    });
    return { ok: true, name: handle.name };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

export async function disconnectModelVaultFolder(): Promise<void> {
  await db.folderHandles.delete(VAULT_HANDLE_KEY);
}

export async function reconnectModelVaultFolder(): Promise<boolean> {
  const entry = await db.folderHandles.get(VAULT_HANDLE_KEY);
  if (!entry) return false;
  const h = entry.handle as PermissionHandle;
  try {
    if (h.requestPermission) {
      const res = await h.requestPermission({ mode: 'readwrite' });
      return res === 'granted';
    }
    return true;
  } catch {
    return false;
  }
}

async function readFolderGgufFiles(): Promise<{
  linkedFolderName: string | null;
  folderPermissionNeeded: boolean;
  folderFiles: FolderGgufFile[];
}> {
  try {
    const entry = await db.folderHandles.get(VAULT_HANDLE_KEY);
    if (!entry) {
      return { linkedFolderName: null, folderPermissionNeeded: false, folderFiles: [] };
    }
    const h = entry.handle as PermissionHandle;
    if (h.queryPermission) {
      const perm = await h.queryPermission({ mode: 'read' });
      if (perm !== 'granted') {
        return {
          linkedFolderName: entry.name,
          folderPermissionNeeded: true,
          folderFiles: [],
        };
      }
    }
    const files: FolderGgufFile[] = [];
    const dirWithEntries = h as unknown as {
      entries?: () => AsyncIterable<[string, FileSystemHandle]>;
    };
    if (dirWithEntries.entries) {
      for await (const [name, child] of dirWithEntries.entries()) {
        if (child.kind === 'file' && name.toLowerCase().endsWith('.gguf')) {
          const f = await (child as FileSystemFileHandle).getFile();
          files.push({ name: f.name, sizeBytes: f.size, file: f });
        }
      }
    }
    return {
      linkedFolderName: entry.name,
      folderPermissionNeeded: false,
      folderFiles: files.sort((a, b) => a.name.localeCompare(b.name)),
    };
  } catch {
    return { linkedFolderName: null, folderPermissionNeeded: false, folderFiles: [] };
  }
}

/**
 * Optionally mirrors downloaded GGUF weights into a user-linked OS folder
 * so models stay safely backed up on disk across browser profiles or resets.
 */
export async function saveBlobToLinkedFolder(fileName: string, blob: Blob): Promise<boolean> {
  try {
    const entry = await db.folderHandles.get(VAULT_HANDLE_KEY);
    if (!entry) return false;
    const h = entry.handle as PermissionHandle;
    if (h.queryPermission) {
      const perm = await h.queryPermission({ mode: 'readwrite' });
      if (perm !== 'granted') return false;
    }
    const fileHandle = await h.getFileHandle(fileName, { create: true });
    const writable = await fileHandle.createWritable();
    await writable.write(blob);
    await writable.close();
    return true;
  } catch {
    return false;
  }
}

async function scanTransformersOnnxCache(): Promise<ChatModelKey[]> {
  if (typeof caches === 'undefined') return [];
  try {
    const cache = await caches.open('transformers-cache');
    const reqs = await cache.keys();
    const urls = reqs.map((r) => r.url);
    const hits: ChatModelKey[] = [];
    for (const key of Object.keys(CHAT_MODELS) as ChatModelKey[]) {
      const onnxSlug = CHAT_MODELS[key].onnxId;
      const hasWeights = urls.some(
        (u) => u.includes(onnxSlug) && (u.endsWith('.onnx') || u.endsWith('.onnx_data'))
      );
      if (hasWeights) hits.push(key);
    }
    return hits;
  } catch {
    return [];
  }
}

async function scanOpfsStorage(): Promise<{ supported: boolean; entries: string[] }> {
  try {
    if (typeof navigator === 'undefined' || !navigator.storage?.getDirectory) {
      return { supported: false, entries: [] };
    }
    const root = await navigator.storage.getDirectory();
    const entries: string[] = [];
    const iterable = root as unknown as {
      entries?: () => AsyncIterable<[string, FileSystemHandle]>;
    };
    if (iterable.entries) {
      for await (const [name] of iterable.entries()) {
        entries.push(name);
        if (entries.length >= 24) break;
      }
    }
    return { supported: true, entries };
  } catch {
    return { supported: false, entries: [] };
  }
}

/**
 * Detects ALL models currently persisted on this device across WebLLM,
 * Transformers.js CPU ONNX cache, Dolphin GGUF Cache API, IndexedDB partial chunks,
 * OPFS directories, and any linked Local Disk Folder.
 */
export async function scanVaultInventory(shaderF16 = true): Promise<VaultInventory> {
  const [storage, cachedOnnxKeys, cachedGgufUrls, partial, folder, opfs] = await Promise.all([
    getStorageHealthInfo(),
    scanTransformersOnnxCache(),
    getCachedGgufUrls(),
    listPartialDownloads(),
    readFolderGgufFiles(),
    scanOpfsStorage(),
  ]);

  const cachedWebLLMKeys: ChatModelKey[] = [];
  for (const key of Object.keys(CHAT_MODELS) as ChatModelKey[]) {
    try {
      const id = resolveWebLLMModelId(key, shaderF16);
      if (await hasModelInCache(id)) {
        cachedWebLLMKeys.push(key);
      }
    } catch {
      // Ignore individual probe errors
    }
  }

  return {
    cachedWebLLMKeys,
    cachedOnnxKeys,
    cachedGgufUrls,
    partialCount: partial.length,
    linkedFolderName: folder.linkedFolderName,
    folderPermissionNeeded: folder.folderPermissionNeeded,
    folderFiles: folder.folderFiles,
    opfsSupported: opfs.supported,
    opfsEntries: opfs.entries,
    storage,
  };
}

export function findCachedDolphinInVault(
  inv: VaultInventory,
  key: keyof typeof DOLPHIN_MODELS
): boolean {
  const spec = DOLPHIN_MODELS[key];
  if (inv.cachedGgufUrls.includes(spec.url)) return true;
  return inv.folderFiles.some((f) => f.name.toLowerCase() === spec.fileName.toLowerCase());
}
