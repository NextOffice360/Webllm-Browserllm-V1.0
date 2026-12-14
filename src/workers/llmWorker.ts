import { WebWorkerMLCEngineHandler } from '@mlc-ai/web-llm';
import { installGlobalResumableFetch } from '../services/ai/resumableFetch';

// Persist fetched model shards in IndexedDB chunks so interrupted downloads auto-resume
installGlobalResumableFetch();

// Runs WebLLM inference off the main React thread so the UI never freezes
const handler = new WebWorkerMLCEngineHandler();

self.onmessage = (msg: MessageEvent) => {
  handler.onmessage(msg);
};
