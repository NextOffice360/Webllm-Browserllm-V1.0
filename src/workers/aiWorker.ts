import { env, pipeline, type FeatureExtractionPipeline } from '@huggingface/transformers';
import {
  createTransformersProgressTracker,
  type TransformersProgressInfo,
} from '../services/ai/progress';
import {
  installGlobalResumableFetch,
  resumableEventToSnapshot,
} from '../services/ai/resumableFetch';

// Force remote HF CDN + Cache API persistence (never require local /models files)
env.allowLocalModels = false;
const resumableFetch = installGlobalResumableFetch({
  onProgress: (ev) => {
    self.postMessage({
      type: 'progress',
      payload: resumableEventToSnapshot(ev),
    });
  },
});
(env as typeof env & { fetch?: typeof fetch }).fetch = resumableFetch;

let embedder: FeatureExtractionPipeline | null = null;
let activeDevice: 'webgpu' | 'wasm' | null = null;
let loadingPromise: Promise<void> | null = null;

export interface EmbedItem {
  id: number;
  text: string;
}

type WorkerInboundMessage =
  | { type: 'loadModel'; payload?: { preferWebGPU?: boolean } }
  | { type: 'embed'; payload: { text: string } }
  | { type: 'embedBatch'; payload: { items: EmbedItem[] } }
  | { type: 'unload' };

async function loadEmbedder(preferWebGPU: boolean) {
  if (embedder) {
    self.postMessage({
      type: 'ready',
      payload: { device: activeDevice ?? 'wasm', message: `Embedding model ready (${activeDevice})` },
    });
    return;
  }

  const devicesToTry: Array<'webgpu' | 'wasm'> = preferWebGPU ? ['webgpu', 'wasm'] : ['wasm'];
  let lastError: unknown = null;

  for (const device of devicesToTry) {
    try {
      const trackProgress = createTransformersProgressTracker();
      self.postMessage({
        type: 'status',
        payload: `Loading 23 MB INT8 model (${device.toUpperCase()})...`,
      });

      embedder = (await pipeline('feature-extraction', 'Xenova/all-MiniLM-L6-v2', {
        device,
        dtype: 'q8',
        progress_callback: (info: TransformersProgressInfo) => {
          const snapshot = trackProgress(info);
          if (snapshot) {
            self.postMessage({ type: 'progress', payload: snapshot });
          }
        },
      })) as FeatureExtractionPipeline;

      activeDevice = device;
      self.postMessage({
        type: 'ready',
        payload: {
          device,
          message: `23 MB INT8 model ready on ${device.toUpperCase()}`,
        },
      });
      return;
    } catch (err) {
      lastError = err;
      embedder = null;
      if (device === 'webgpu') {
        self.postMessage({
          type: 'status',
          payload: 'WebGPU embeddings unavailable, falling back to WASM...',
        });
      }
    }
  }

  const message = lastError instanceof Error ? lastError.message : String(lastError);
  self.postMessage({ type: 'error', payload: message });
}

async function ensureEmbedder(): Promise<FeatureExtractionPipeline> {
  if (embedder) return embedder;
  if (!loadingPromise) {
    const hasGpu = typeof navigator !== 'undefined' && 'gpu' in navigator;
    loadingPromise = loadEmbedder(hasGpu).finally(() => {
      loadingPromise = null;
    });
  }
  await loadingPromise;
  if (!embedder) {
    throw new Error('Embedding model failed to initialize.');
  }
  return embedder;
}

self.onmessage = async (e: MessageEvent<WorkerInboundMessage>) => {
  const { type } = e.data;

  if (type === 'unload') {
    if (embedder && typeof (embedder as { dispose?: () => Promise<void> }).dispose === 'function') {
      await (embedder as { dispose: () => Promise<void> }).dispose().catch(() => {});
    }
    embedder = null;
    activeDevice = null;
    loadingPromise = null;
    self.close();
    return;
  }

  if (type === 'loadModel') {
    const preferWebGPU = e.data.payload?.preferWebGPU ?? true;
    if (!loadingPromise) {
      loadingPromise = loadEmbedder(preferWebGPU).finally(() => {
        loadingPromise = null;
      });
    }
    await loadingPromise;
    return;
  }

  if (type === 'embed') {
    try {
      const model = await ensureEmbedder();
      const { text } = e.data.payload;
      const output = await model(text, { pooling: 'mean', normalize: true });
      const embedding = Array.from(output.data as Float32Array);
      self.postMessage({ type: 'embeddingResult', payload: { text, embedding } });
    } catch (err) {
      self.postMessage({
        type: 'error',
        payload: err instanceof Error ? err.message : String(err),
      });
    }
    return;
  }

  if (type === 'embedBatch') {
    try {
      const model = await ensureEmbedder();
      const { items } = e.data.payload;
      const results: Array<{ id: number; embedding: number[] }> = [];
      const startedAt = performance.now();

      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        const output = await model(item.text, { pooling: 'mean', normalize: true });
        results.push({ id: item.id, embedding: Array.from(output.data as Float32Array) });

        const completed = i + 1;
        const remaining = items.length - completed;
        const percent = Math.round((completed / items.length) * 100);
        const elapsedSec = Math.max((performance.now() - startedAt) / 1000, 0.05);
        const avgPerItem = elapsedSec / completed;
        const etaSeconds = remaining > 0 ? avgPerItem * remaining : 0;

        self.postMessage({
          type: 'batchProgress',
          payload: {
            percent,
            remainingPercent: Math.max(0, 100 - percent),
            completedItems: completed,
            totalItems: items.length,
            remainingItems: remaining,
            etaSeconds,
            phaseLabel: `Indexing items (${completed} of ${items.length})`,
          },
        });
      }

      self.postMessage({ type: 'batchResult', payload: { results } });
    } catch (err) {
      self.postMessage({
        type: 'error',
        payload: err instanceof Error ? err.message : String(err),
      });
    }
  }
};
