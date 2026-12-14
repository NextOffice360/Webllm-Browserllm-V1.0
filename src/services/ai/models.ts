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

export type ModelTier = 'fast' | 'balanced' | 'high-quality';
export type ModelCapability =
  | 'chat'
  | 'reasoning'
  | 'coding'
  | 'math'
  | 'summarization'
  | 'urdu'
  | 'vision'
  | 'multimodal';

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
  /** Intelligent catalog metadata (verified runtimes only). */
  tier: ModelTier;
  capabilities: ModelCapability[];
  contextTokens: number;
  approximateMemoryMB: number;
  minimumRamGB: number;
  preferredRamGB: number;
  requiresWebgpuForBestPerformance: boolean;
  license: string;
  sourceLabel: string;
  sourceUrl: string;
  verifiedRuntime: 'webllm' | 'transformers-wasm';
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
  /** Intelligent catalog metadata for the resumable GGUF path. */
  tier: ModelTier;
  capabilities: ModelCapability[];
  contextTokens: number;
  approximateMemoryMB: number;
  minimumRamGB: number;
  preferredRamGB: number;
  license: string;
  sourceLabel: string;
  verifiedRuntime: 'wllama-gguf';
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
    tier: 'fast',
    capabilities: ['chat', 'summarization'],
    contextTokens: 2048,
    approximateMemoryMB: 260,
    minimumRamGB: 2,
    preferredRamGB: 4,
    requiresWebgpuForBestPerformance: false,
    license: 'Apache-2.0',
    sourceLabel: 'Hugging Face · onnx-community / MLC',
    sourceUrl: 'https://huggingface.co/onnx-community/SmolLM2-135M-Instruct-ONNX',
    verifiedRuntime: 'transformers-wasm',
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
    tier: 'balanced',
    capabilities: ['chat', 'summarization', 'coding'],
    contextTokens: 2048,
    approximateMemoryMB: 450,
    minimumRamGB: 3,
    preferredRamGB: 6,
    requiresWebgpuForBestPerformance: false,
    license: 'Apache-2.0',
    sourceLabel: 'Hugging Face · onnx-community / MLC',
    sourceUrl: 'https://huggingface.co/onnx-community/SmolLM2-360M-Instruct-ONNX',
    verifiedRuntime: 'transformers-wasm',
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
    tier: 'high-quality',
    capabilities: ['chat', 'reasoning', 'coding', 'math', 'summarization', 'urdu'],
    contextTokens: 4096,
    approximateMemoryMB: 700,
    minimumRamGB: 4,
    preferredRamGB: 8,
    requiresWebgpuForBestPerformance: true,
    license: 'Apache-2.0',
    sourceLabel: 'Hugging Face · onnx-community / MLC',
    sourceUrl: 'https://huggingface.co/onnx-community/Qwen2.5-0.5B-Instruct-ONNX',
    verifiedRuntime: 'transformers-wasm',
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
    tier: 'fast',
    capabilities: ['chat', 'coding', 'summarization'],
    contextTokens: 4096,
    approximateMemoryMB: 650,
    minimumRamGB: 3,
    preferredRamGB: 4,
    license: 'Apache-2.0 (base model terms apply)',
    sourceLabel: 'Hugging Face · bartowski GGUF',
    verifiedRuntime: 'wllama-gguf',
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
    tier: 'balanced',
    capabilities: ['chat', 'coding', 'summarization'],
    contextTokens: 4096,
    approximateMemoryMB: 1300,
    minimumRamGB: 4,
    preferredRamGB: 6,
    license: 'Llama Community License (base model terms apply)',
    sourceLabel: 'Hugging Face · bartowski GGUF',
    verifiedRuntime: 'wllama-gguf',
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
    tier: 'balanced',
    capabilities: ['chat', 'reasoning', 'coding', 'math', 'summarization', 'urdu'],
    contextTokens: 8192,
    approximateMemoryMB: 1900,
    minimumRamGB: 6,
    preferredRamGB: 8,
    license: 'Apache-2.0 (base model terms apply)',
    sourceLabel: 'Hugging Face · bartowski GGUF',
    verifiedRuntime: 'wllama-gguf',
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
    tier: 'high-quality',
    capabilities: ['chat', 'reasoning', 'coding', 'math', 'summarization', 'urdu'],
    contextTokens: 8192,
    approximateMemoryMB: 2800,
    minimumRamGB: 8,
    preferredRamGB: 16,
    license: 'Apache-2.0 (base model terms apply)',
    sourceLabel: 'Hugging Face · bartowski GGUF',
    verifiedRuntime: 'wllama-gguf',
  },
};

export type CatalogModelSpec = ChatModelSpec | DolphinModelSpec;

export interface HardwareAssessment {
  status: 'recommended' | 'compatible' | 'tight' | 'not-recommended';
  label: string;
  reason: string;
  estimatedPerformance: string;
}

/**
 * Single registry view over every existing runtime. New verified models are
 * added by extending CHAT_MODELS/DOLPHIN_MODELS — the UI and guards consume
 * this list instead of hardcoding sections independently.
 */
export const MODEL_CATALOG: CatalogModelSpec[] = [
  ...Object.values(CHAT_MODELS),
  ...Object.values(DOLPHIN_MODELS),
];

/**
 * Conservative compatibility estimate from browser-visible hardware facts.
 * `deviceMemory` is capped/rounded by browsers, so unknown RAM falls back
 * to heap + GPU-buffer signals and never claims a precise VRAM figure.
 */
export function assessModelForDevice(
  spec: CatalogModelSpec,
  caps: Pick<
    DeviceCapabilities,
    'deviceMemoryGB' | 'webgpuAvailable' | 'maxBufferMB' | 'cpuCores' | 'jsHeapLimitMB'
  > | null
): HardwareAssessment {
  const ramGB = caps?.deviceMemoryGB ?? null;
  const gpuBufferMB = caps?.maxBufferMB ?? null;
  const cores = caps?.cpuCores ?? 2;
  const needsGpuBuffer = spec.tier === 'high-quality' && 'requiresWebgpuForBestPerformance' in spec && spec.requiresWebgpuForBestPerformance;

  if (ramGB !== null && ramGB < spec.minimumRamGB) {
    return {
      status: 'not-recommended',
      label: 'Not recommended for this device',
      reason: `This browser reports about ${ramGB} GB device memory; ${spec.label} needs roughly ${spec.minimumRamGB} GB minimum. Choose a smaller model or a local server.`,
      estimatedPerformance: 'High risk of tab termination',
    };
  }
  if (needsGpuBuffer && caps && !caps.webgpuAvailable) {
    return {
      status: 'tight',
      label: 'CPU fallback only',
      reason: 'WebGPU is unavailable here, so this model will run through the slower WASM CPU path.',
      estimatedPerformance: cores >= 8 ? 'Usable on CPU, noticeably slower' : 'Slow on CPU',
    };
  }
  if (gpuBufferMB !== null && gpuBufferMB < 256 && spec.tier === 'high-quality') {
    return {
      status: 'tight',
      label: 'Tight GPU memory',
      reason: `Reported GPU buffer is about ${gpuBufferMB} MB. The app will prefer CPU mode for larger models on this device.`,
      estimatedPerformance: 'Reduced; CPU fallback likely',
    };
  }
  if (ramGB !== null && ramGB >= spec.preferredRamGB) {
    const cpuOnlyLargeModel =
      caps !== null && !caps.webgpuAvailable && spec.tier !== 'fast';
    return {
      status: cpuOnlyLargeModel ? 'compatible' : 'recommended',
      label: cpuOnlyLargeModel ? 'Compatible — CPU path' : 'Recommended for this device',
      reason: `Reported memory (${ramGB} GB) meets the preferred ${spec.preferredRamGB} GB for ${spec.label}.${cpuOnlyLargeModel ? ' WebGPU is unavailable, so expect slower CPU generation.' : ''}`,
      estimatedPerformance: caps?.webgpuAvailable
        ? 'Best available browser performance'
        : cpuOnlyLargeModel
          ? 'Usable on CPU, slower than WebGPU'
          : 'Good CPU performance',
    };
  }
  return {
    status: 'compatible',
    label: 'Compatible',
    reason: ramGB === null
      ? 'Browser did not expose device RAM; compatibility is estimated from GPU/heap signals. Watch for tab memory pressure.'
      : `Reported memory (${ramGB} GB) meets the ${spec.minimumRamGB} GB minimum; preferred is ${spec.preferredRamGB} GB.`,
    estimatedPerformance: caps?.webgpuAvailable ? 'Good with WebGPU' : cores >= 8 ? 'Good on multi-core CPU' : 'Slower on this CPU',
  };
}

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

/**
 * Six-state GPU report. Each state is measured independently — a detected
 * GPU does NOT imply WebGPU, an adapter does NOT imply a device, and a
 * device does NOT imply a model is actually inferring on GPU.
 * - detected:     a GPU is visible (WebGL renderer string)
 * - webgpuApi:    `navigator.gpu` exists in a secure context
 * - adapter:      `requestAdapter()` returned an adapter (and which one)
 * - device:       `requestDevice()` succeeded on that adapter
 * - runtimeReady: adapter+device+limits satisfy WebLLM's needs
 * - inferenceGpu: set ONLY after a WebLLM load actually succeeds (runtime)
 */
export interface GpuCapabilityReport {
  detected: boolean;
  renderer: string | null;
  vendor: string | null;
  architecture: string | null;
  isFallbackAdapter: boolean | null;
  webgpuApi: boolean;
  adapter: boolean;
  adapterName: string | null;
  device: boolean;
  runtimeReady: boolean;
  inferenceGpu: boolean;
  shaderF16: boolean;
  maxBufferMB: number | null;
  /** Human-readable per-state diagnostics (never collapsed into one bool). */
  detail: string;
}

export interface DeviceCapabilities {
  webgpuAvailable: boolean;
  shaderF16: boolean;
  gpuDescription: string;
  gpuReport: GpuCapabilityReport;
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

interface WebGlDebugInfo {
  UNMASKED_RENDERER_WEBGL: number;
}

/** Best-effort GPU identity via WebGL (works even when WebGPU has no adapter). */
function readWebGlRenderer(): string | null {
  try {
    const canvas = document.createElement('canvas');
    const gl = (canvas.getContext('webgl2') || canvas.getContext('webgl')) as WebGLRenderingContext | null;
    if (!gl) return null;
    const ext = gl.getExtension('WEBGL_debug_renderer_info') as WebGlDebugInfo | null;
    const renderer = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : null;
    return renderer && renderer !== 'null' ? renderer : null;
  } catch {
    return null;
  }
}

/** Races a promise against a timeout so a hung adapter probe can't stall boot. */
async function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<null>((resolve) => {
        timer = setTimeout(() => resolve(null), ms);
      }),
    ]);
  } catch {
    return null;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export async function detectDeviceCapabilities(): Promise<DeviceCapabilities> {
  const nav = navigator as NavigatorWithExtras;
  const cpuCores = nav.hardwareConcurrency || 2;
  const deviceMemoryGB = typeof nav.deviceMemory === 'number' ? nav.deviceMemory : null;
  const cacheApiAvailable = typeof caches !== 'undefined';
  const heap = readJSHeapStats();

  // ── State 1: GPU detected (WebGL identity — independent of WebGPU) ──
  const renderer = readWebGlRenderer();
  const gpuDetected = renderer !== null;

  // ── State 2: WebGPU API present ──
  const webgpuApi = typeof nav.gpu !== 'undefined' && Boolean(window.isSecureContext);

  let adapterObj: GPUAdapter | null = null;
  let adapterName: string | null = null;
  let vendor: string | null = null;
  let architecture: string | null = null;
  let isFallbackAdapter: boolean | null = null;
  let shaderF16 = false;
  let maxBufferMB: number | null = null;
  let deviceOk = false;
  let adapterError: string | null = null;

  if (webgpuApi && nav.gpu) {
    // ── State 3: adapter (default, then high-performance hint) ──
    try {
      adapterObj = await withTimeout(nav.gpu.requestAdapter(), 4000);
      if (!adapterObj) {
        adapterObj = await withTimeout(
          nav.gpu.requestAdapter({ powerPreference: 'high-performance' }),
          4000
        );
      }
    } catch (err) {
      adapterError = err instanceof Error ? err.message : String(err);
    }

    if (adapterObj) {
      shaderF16 = adapterObj.features.has('shader-f16');
      const info = adapterObj.info;
      vendor = info?.vendor ?? null;
      architecture = info?.architecture ?? null;
      isFallbackAdapter = info?.isFallbackAdapter ?? null;
      const parts = [info?.description, info?.vendor, info?.architecture].filter(Boolean);
      adapterName = parts.length > 0 ? parts.join(' · ') : 'WebGPU adapter';
      const maxBuf = adapterObj.limits?.maxStorageBufferBindingSize;
      if (typeof maxBuf === 'number') {
        maxBufferMB = Math.round(maxBuf / (1024 * 1024));
      }

      // ── State 4: device creation (proves the adapter really works) ──
      try {
        const device = await withTimeout(adapterObj.requestDevice(), 5000);
        deviceOk = Boolean(device);
        if (device) {
          const devMax = (device.limits as GPUDevice['limits'] | undefined)?.maxStorageBufferBindingSize;
          if (typeof devMax === 'number') {
            maxBufferMB = Math.round(devMax / (1024 * 1024));
          }
          device.destroy?.();
        }
      } catch {
        deviceOk = false;
      }
    }
  }

  const adapterOk = adapterObj !== null;
  // ── State 5: WebLLM runtime readiness (adapter + device + sane limits) ──
  const runtimeReady = adapterOk && deviceOk && (maxBufferMB === null || maxBufferMB >= 128);
  // `webgpuAvailable` backwards-compat alias now means runtimeReady, NOT
  // merely "an adapter existed". UI must use gpuReport for the full picture.
  const webgpuAvailable = runtimeReady;

  const gpuDescription = runtimeReady
    ? (adapterName ?? 'WebGPU ready')
    : adapterOk
      ? `${adapterName ?? 'WebGPU adapter'} found, but device init ${
          deviceOk ? 'reported tight limits' : 'failed'
        } — WebLLM will use CPU fallback`
      : webgpuApi
        ? 'WebGPU API present, but no adapter returned by this browser (GPU may still render via WebGL) — CPU fallback'
        : gpuDetected
          ? `${renderer} detected via WebGL; WebGPU API unavailable in this browser — CPU fallback`
          : 'No GPU detected by this browser — CPU fallback';

  const gpuReport: GpuCapabilityReport = {
    detected: gpuDetected,
    renderer,
    vendor,
    architecture,
    isFallbackAdapter,
    webgpuApi,
    adapter: adapterOk,
    adapterName,
    device: deviceOk,
    runtimeReady,
    inferenceGpu: false, // flipped only by ChatStudio after a real WebLLM load
    shaderF16,
    maxBufferMB,
    detail: adapterError
      ? `Adapter probe error: ${adapterError}`
      : gpuDescription,
  };

  const recommendedEngine = runtimeReady ? 'webgpu-webllm' : 'wasm-transformers';
  const isVeryLowRam = deviceMemoryGB !== null && deviceMemoryGB <= 4;
  // Hardware-aware recommendation over the verified built-in catalog:
  // low RAM or no WebLLM-ready device → Fast; ample RAM + ready device →
  // High-Quality (0.5B); otherwise the Balanced 360M sweet spot.
  const recommendedModel: ChatModelKey =
    isVeryLowRam || !runtimeReady
      ? 'smollm2-135m'
      : deviceMemoryGB !== null && deviceMemoryGB >= 8 && maxBufferMB !== null && maxBufferMB >= 256
        ? 'qwen2.5-0.5b'
        : 'smollm2-360m';
  const isolated = typeof self !== 'undefined' ? Boolean(self.crossOriginIsolated) : false;
  const recommendedCpuThreads = isolated ? Math.min(Math.max(cpuCores - 1, 2), 6) : 1;

  return {
    webgpuAvailable,
    shaderF16,
    gpuDescription,
    gpuReport,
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
