export type ChatModelKey = 'smollm2-135m' | 'smollm2-360m' | 'qwen2.5-0.5b';
export type DolphinModelKey = 'dolphin-0.5b' | 'dolphin-1b' | 'dolphin-1.5b' | 'dolphin-3b';
export type ModelSourceMode = ChatModelKey | DolphinModelKey | 'local-gguf' | 'local-server';

export type EnginePreference = 'auto' | 'webgpu' | 'wasm';
export type ActiveEngineBackend =
  | 'webgpu-webllm'
  | 'wasm-transformers'
  | 'wllama-gguf'
  | 'local-server';

export type ResponseLengthPreset = 'fast' | 'balanced' | 'detailed';

export const RESPONSE_LENGTH_TOKENS: Record<ResponseLengthPreset, number> = {
  fast: 140,
  balanced: 256,
  detailed: 512,
};

export interface ChatModelSpec {
  key: ChatModelKey;
  label: string;
  params: string;
  approxDownloadLabel: string;
  recommendedFor: string;
  description: string;
  webllmIdF16: string;
  webllmIdF32: string;
  onnxId: string;
  onnxDtype: 'q4' | 'q8';
}

export interface DolphinModelSpec {
  key: DolphinModelKey;
  label: string;
  shortLabel: string;
  params: string;
  approxDownloadLabel: string;
  approxMB: number;
  recommendedFor: string;
  badge?: string;
  description: string;
  fileName: string;
  url: string;
  quant: string;
}

export const CHAT_MODELS: Record<ChatModelKey, ChatModelSpec> = {
  'smollm2-135m': {
    key: 'smollm2-135m',
    label: 'SmolLM2 135M',
    params: '135M',
    approxDownloadLabel: '~150 MB',
    recommendedFor: 'Phones & 3–4 GB RAM',
    description:
      'Ultra-lightweight model. Loads fastest and uses minimal memory for quick summaries and categorization.',
    webllmIdF16: 'SmolLM2-135M-Instruct-q0f16-MLC',
    webllmIdF32: 'SmolLM2-135M-Instruct-q0f32-MLC',
    onnxId: 'onnx-community/SmolLM2-135M-Instruct-ONNX',
    onnxDtype: 'q4',
  },
  'smollm2-360m': {
    key: 'smollm2-360m',
    label: 'SmolLM2 360M',
    params: '360M',
    approxDownloadLabel: '~250 MB',
    recommendedFor: 'Balanced speed & quality',
    description:
      '4-bit quantized edge model. Noticeably better answers while keeping memory usage low.',
    webllmIdF16: 'SmolLM2-360M-Instruct-q4f16_1-MLC',
    webllmIdF32: 'SmolLM2-360M-Instruct-q4f32_1-MLC',
    onnxId: 'onnx-community/SmolLM2-360M-Instruct-ONNX',
    onnxDtype: 'q4',
  },
  'qwen2.5-0.5b': {
    key: 'qwen2.5-0.5b',
    label: 'Qwen 2.5 (0.5B)',
    params: '0.5B',
    approxDownloadLabel: '~380 MB',
    recommendedFor: 'Stronger reasoning (4–8 GB+ RAM)',
    description:
      'Best instruction following and math accuracy for invoices, emails, and multi-step prompts.',
    webllmIdF16: 'Qwen2.5-0.5B-Instruct-q4f16_1-MLC',
    webllmIdF32: 'Qwen2.5-0.5B-Instruct-q4f32_1-MLC',
    onnxId: 'onnx-community/Qwen2.5-0.5B-Instruct-ONNX',
    onnxDtype: 'q4',
  },
};

export const DOLPHIN_MODELS: Record<DolphinModelKey, DolphinModelSpec> = {
  'dolphin-0.5b': {
    key: 'dolphin-0.5b',
    label: 'Dolphin 3.0 Qwen2.5 (0.5B)',
    shortLabel: 'Dolphin 0.5B',
    params: '0.5B',
    approxDownloadLabel: '333 MB',
    approxMB: 333.2,
    recommendedFor: 'Phones & 3–4 GB RAM',
    badge: 'Smallest Uncensored',
    quant: 'IQ4_XS',
    description:
      'Smallest all-in-one uncensored GGUF. Fast responses, general Q&A, and coding with zero refusal filters.',
    fileName: 'Dolphin3.0-Qwen2.5-0.5B-IQ4_XS.gguf',
    url: 'https://huggingface.co/bartowski/Dolphin3.0-Qwen2.5-0.5B-GGUF/resolve/main/Dolphin3.0-Qwen2.5-0.5B-IQ4_XS.gguf',
  },
  'dolphin-1b': {
    key: 'dolphin-1b',
    label: 'Dolphin 3.0 Llama 3.2 (1B)',
    shortLabel: 'Dolphin 1B',
    params: '1B',
    approxDownloadLabel: '770 MB',
    approxMB: 770.3,
    recommendedFor: '4–6 GB RAM phones & laptops',
    quant: 'Q4_K_M',
    description:
      'Fast 1B Llama 3.2 all-in-one uncensored model for natural conversation, writing, and summarization.',
    fileName: 'Dolphin3.0-Llama3.2-1B-Q4_K_M.gguf',
    url: 'https://huggingface.co/bartowski/Dolphin3.0-Llama3.2-1B-GGUF/resolve/main/Dolphin3.0-Llama3.2-1B-Q4_K_M.gguf',
  },
  'dolphin-1.5b': {
    key: 'dolphin-1.5b',
    label: 'Dolphin 3.0 Qwen2.5 (1.5B)',
    shortLabel: 'Dolphin 1.5B',
    params: '1.5B',
    approxDownloadLabel: '854 MB',
    approxMB: 854.2,
    recommendedFor: '6 GB+ RAM (Sweet Spot)',
    badge: 'Best Balance',
    quant: 'IQ4_XS',
    description:
      'Highest quality-to-size all-in-one uncensored model under 1 GB. Great reasoning, coding, and instruction following.',
    fileName: 'Dolphin3.0-Qwen2.5-1.5B-IQ4_XS.gguf',
    url: 'https://huggingface.co/bartowski/Dolphin3.0-Qwen2.5-1.5B-GGUF/resolve/main/Dolphin3.0-Qwen2.5-1.5B-IQ4_XS.gguf',
  },
  'dolphin-3b': {
    key: 'dolphin-3b',
    label: 'Dolphin 3.0 Qwen2.5 (3B)',
    shortLabel: 'Dolphin 3B',
    params: '3B',
    approxDownloadLabel: '1.39 GB',
    approxMB: 1387.0,
    recommendedFor: 'Desktop 8–16 GB RAM',
    badge: 'Max 3B Params',
    quant: 'Q3_K_S',
    description:
      'Maximum 3B parameters compressed for desktop browsers. Highest depth & instruction accuracy (heavy RAM usage).',
    fileName: 'Dolphin3.0-Qwen2.5-3b-Q3_K_S.gguf',
    url: 'https://huggingface.co/bartowski/Dolphin3.0-Qwen2.5-3b-GGUF/resolve/main/Dolphin3.0-Qwen2.5-3b-Q3_K_S.gguf',
  },
};

export function isChatModelKey(mode: ModelSourceMode): mode is ChatModelKey {
  return mode in CHAT_MODELS;
}

export function isDolphinModelKey(mode: ModelSourceMode): mode is DolphinModelKey {
  return mode in DOLPHIN_MODELS;
}

export const EMBEDDING_MODEL = {
  id: 'Xenova/all-MiniLM-L6-v2',
  dtype: 'q8' as const,
  approxSizeLabel: '~23 MB (INT8)',
};

export interface DeviceCapabilities {
  webgpuAvailable: boolean;
  shaderF16: boolean;
  gpuDescription: string;
  maxBufferMB: number | null;
  deviceMemoryGB: number | null;
  cpuCores: number;
  crossOriginIsolated: boolean;
  recommendedCpuThreads: number;
  cacheApiAvailable: boolean;
  jsHeapUsedMB: number | null;
  jsHeapLimitMB: number | null;
  recommendedEngine: 'webgpu-webllm' | 'wasm-transformers';
  recommendedModel: ChatModelKey;
}

interface NavigatorWithExtras extends Navigator {
  deviceMemory?: number;
}

interface PerformanceWithMemory extends Performance {
  memory?: {
    usedJSHeapSize: number;
    totalJSHeapSize: number;
    jsHeapSizeLimit: number;
  };
}

export function readJSHeapStats(): { usedMB: number | null; limitMB: number | null } {
  const perf = performance as PerformanceWithMemory;
  if (!perf.memory) {
    return { usedMB: null, limitMB: null };
  }
  return {
    usedMB: Math.round(perf.memory.usedJSHeapSize / (1024 * 1024)),
    limitMB: Math.round(perf.memory.jsHeapSizeLimit / (1024 * 1024)),
  };
}

export async function detectDeviceCapabilities(): Promise<DeviceCapabilities> {
  const nav = navigator as NavigatorWithExtras;
  const cpuCores = nav.hardwareConcurrency || 2;
  const deviceMemoryGB = typeof nav.deviceMemory === 'number' ? nav.deviceMemory : null;
  const cacheApiAvailable = typeof caches !== 'undefined';
  const heap = readJSHeapStats();

  let webgpuAvailable = false;
  let shaderF16 = false;
  let gpuDescription = 'WebGPU unavailable (will use WASM CPU fallback)';
  let maxBufferMB: number | null = null;

  if (nav.gpu) {
    try {
      const adapter = await nav.gpu.requestAdapter();
      if (adapter) {
        webgpuAvailable = true;
        shaderF16 = adapter.features.has('shader-f16');
        const info = adapter.info;
        const parts = [info?.description, info?.vendor, info?.architecture].filter(Boolean);
        gpuDescription = parts.length > 0 ? parts.join(' · ') : 'WebGPU Adapter Ready';
        const maxBuf = adapter.limits?.maxStorageBufferBindingSize;
        if (typeof maxBuf === 'number') {
          maxBufferMB = Math.round(maxBuf / (1024 * 1024));
        }
      }
    } catch {
      webgpuAvailable = false;
    }
  }

  const recommendedEngine = webgpuAvailable ? 'webgpu-webllm' : 'wasm-transformers';
  const isVeryLowRam = deviceMemoryGB !== null && deviceMemoryGB <= 4;
  const recommendedModel: ChatModelKey =
    !webgpuAvailable || isVeryLowRam ? 'smollm2-135m' : 'smollm2-360m';
  const isolated = typeof self !== 'undefined' ? Boolean(self.crossOriginIsolated) : false;
  const recommendedCpuThreads = isolated ? Math.min(Math.max(cpuCores - 1, 2), 6) : 1;

  return {
    webgpuAvailable,
    shaderF16,
    gpuDescription,
    maxBufferMB,
    deviceMemoryGB,
    cpuCores,
    crossOriginIsolated: isolated,
    recommendedCpuThreads,
    cacheApiAvailable,
    jsHeapUsedMB: heap.usedMB,
    jsHeapLimitMB: heap.limitMB,
    recommendedEngine,
    recommendedModel,
  };
}

export function resolveWebLLMModelId(key: ChatModelKey, shaderF16: boolean): string {
  const spec = CHAT_MODELS[key];
  return shaderF16 ? spec.webllmIdF16 : spec.webllmIdF32;
}
