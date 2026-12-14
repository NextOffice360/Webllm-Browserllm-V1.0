import {
  env,
  InterruptableStoppingCriteria,
  pipeline,
  TextStreamer,
  type TextGenerationPipeline,
} from '@huggingface/transformers';
import {
  createTransformersProgressTracker,
  type TransformersProgressInfo,
} from '../services/ai/progress';
import {
  installGlobalResumableFetch,
  resumableEventToSnapshot,
} from '../services/ai/resumableFetch';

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

export interface ChatTurnMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

type WasmWorkerInbound =
  | { type: 'load'; payload: { modelId: string; dtype: 'q4' | 'q8' } }
  | {
      type: 'generate';
      payload: {
        messages: ChatTurnMessage[];
        maxNewTokens?: number;
        temperature?: number;
      };
    }
  | { type: 'abort' }
  | { type: 'unload' };

let generator: TextGenerationPipeline | null = null;
let loadedModelId: string | null = null;
let activeStoppingCriteria: InterruptableStoppingCriteria | null = null;

self.onmessage = async (e: MessageEvent<WasmWorkerInbound>) => {
  const { type } = e.data;

  if (type === 'abort') {
    activeStoppingCriteria?.interrupt();
    return;
  }

  if (type === 'unload') {
    activeStoppingCriteria?.interrupt();
    activeStoppingCriteria = null;
    if (generator && typeof generator.dispose === 'function') {
      await generator.dispose().catch(() => {});
    }
    generator = null;
    loadedModelId = null;
    self.postMessage({ type: 'unloaded' });
    // Close the worker context so WASM ArrayBuffers are released promptly to OS
    self.close();
    return;
  }

  if (type === 'load') {
    const { modelId, dtype } = e.data.payload;
    const trackProgress = createTransformersProgressTracker();

    try {
      if (generator && loadedModelId === modelId) {
        self.postMessage({ type: 'ready', payload: { modelId } });
        return;
      }

      if (generator && typeof generator.dispose === 'function') {
        await generator.dispose();
        generator = null;
      }

      self.postMessage({
        type: 'status',
        payload: 'Connecting to Hugging Face cache...',
      });

      generator = (await pipeline('text-generation', modelId, {
        device: 'wasm',
        dtype,
        progress_callback: (info: TransformersProgressInfo) => {
          const snapshot = trackProgress(info);
          if (snapshot) {
            self.postMessage({ type: 'progress', payload: snapshot });
          }
        },
      })) as TextGenerationPipeline;

      loadedModelId = modelId;
      self.postMessage({ type: 'ready', payload: { modelId } });
    } catch (err) {
      generator = null;
      loadedModelId = null;
      self.postMessage({
        type: 'error',
        payload: err instanceof Error ? err.message : String(err),
      });
    }
    return;
  }

  if (type === 'generate') {
    if (!generator) {
      self.postMessage({ type: 'error', payload: 'Model is not loaded yet.' });
      return;
    }

    const stoppingCriteria = new InterruptableStoppingCriteria();
    activeStoppingCriteria = stoppingCriteria;
    const { messages, maxNewTokens = 192, temperature = 0.7 } = e.data.payload;
    const startedAt = performance.now();
    let streamedText = '';
    let tokenCount = 0;

    try {
      const streamer = new TextStreamer(generator.tokenizer, {
        skip_prompt: true,
        skip_special_tokens: true,
        callback_function: (chunk: string) => {
          if (stoppingCriteria.interrupted) return;
          streamedText += chunk;
          tokenCount += 1;
          self.postMessage({ type: 'token', payload: { chunk, text: streamedText } });
        },
      });

      const output = await generator(messages, {
        max_new_tokens: maxNewTokens,
        temperature,
        do_sample: temperature > 0,
        streamer,
        stopping_criteria: [stoppingCriteria],
      });

      const elapsedSec = Math.max((performance.now() - startedAt) / 1000, 0.01);
      let finalText = streamedText;

      if (!finalText && Array.isArray(output) && output[0]?.generated_text) {
        const gen = output[0].generated_text;
        if (Array.isArray(gen)) {
          const lastContent = gen[gen.length - 1]?.content;
          finalText = typeof lastContent === 'string' ? lastContent : '';
        } else if (typeof gen === 'string') {
          finalText = gen;
        }
      }

      self.postMessage({
        type: 'done',
        payload: {
          text: finalText,
          stopped: stoppingCriteria.interrupted,
          stats: `${stoppingCriteria.interrupted ? 'Stopped · ' : ''}CPU Mode · ${(tokenCount / elapsedSec).toFixed(1)} tok/s · ${elapsedSec.toFixed(1)}s`,
        },
      });
    } catch (err) {
      self.postMessage({
        type: 'error',
        payload: err instanceof Error ? err.message : String(err),
      });
    } finally {
      if (activeStoppingCriteria === stoppingCriteria) {
        activeStoppingCriteria = null;
      }
    }
  }
};
