export type RuntimeBackendId =
  | 'webgpu-webllm'
  | 'wasm-transformers'
  | 'wllama-gguf'
  | 'local-server'
  | 'deterministic-router';

export type CacheBackendKind = 'cache' | 'opfs' | 'indexeddb' | 'disk-folder';

export interface ExecutionTelemetry {
  backend: RuntimeBackendId;
  modelLabel: string;
  ttfbMs: number;
  totalMs: number;
  chunksOrTokens: number;
  tokensPerSec: number;
  routedBy: 'intent-fastpath' | 'llm-inference';
  timestamp: number;
}

export interface ExecutionTaskStep {
  id: string;
  label: string;
  status: 'pending' | 'running' | 'done' | 'error';
  detail?: string;
  durationMs?: number;
}

export interface ContextBucketItem {
  id: string;
  label: string;
  tokens: number;
  color: 'accent' | 'purple' | 'lime' | 'amber' | 'neutral';
}

export interface ContextBudgetSnapshot {
  usedTokens: number;
  maxTokens: number;
  usedPercent: number;
  buckets: ContextBucketItem[];
}

export interface ParsedPageMeta {
  page: number;
  charCount: number;
  ocrUsed: boolean;
}

export interface ParsedDocumentMeta {
  fileName: string;
  ext: string;
  sizeBytes: number;
  pageCount: number;
  wordCount: number;
  ocrUsed: boolean;
  ocrLang?: string;
  durationMs: number;
  pages?: ParsedPageMeta[];
}

export type IntentCategory =
  | 'slash-command'
  | 'math'
  | 'datetime'
  | 'kb-inventory'
  | 'erp-lookup'
  | 'llm';

export interface IntentRouteDecision {
  handled: boolean;
  category: IntentCategory;
  reply?: string;
  latencyMs: number;
  summaryLabel?: string;
}

export interface AppNotificationItem {
  id: string;
  title: string;
  description?: string;
  tone: 'info' | 'success' | 'warning' | 'error';
  createdAt: number;
  read: boolean;
  source?: string;
}
