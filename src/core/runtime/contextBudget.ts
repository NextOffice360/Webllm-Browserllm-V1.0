import type { ContextBudgetSnapshot } from '@/core/schemas';

/**
 * Conservative cross-tokenizer estimate (~4 chars per token for Latin,
 * ~2.2 chars per token for Urdu/Arabic script) so low-RAM browser tabs never overflow.
 */
export function estimateTokens(text: string): number {
  if (!text) return 0;
  const nonAscii = (text.match(/[^\x00-\x7F]/g) || []).length;
  const ascii = text.length - nonAscii;
  return Math.ceil(ascii / 4 + nonAscii / 2.2);
}

export interface ChatApiMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

/**
 * Trims a prepared message list so its estimated tokens fit the model's
 * context window minus the reserved output budget. Oldest history turns are
 * dropped first; the system message and the latest user prompt are kept
 * whole when they alone fit, otherwise the system body is truncated from
 * the end (RAG/attachment tail) so a send never fails with a server-side
 * "request exceeds context size" rejection.
 */
export function trimMessagesToContext(
  messages: ChatApiMessage[],
  maxContextTokens: number,
  reservedOutputTokens: number
): ChatApiMessage[] {
  const budget = Math.max(256, maxContextTokens - Math.max(64, reservedOutputTokens));
  const tokenTotal = (list: ChatApiMessage[]) =>
    list.reduce((sum, m) => sum + estimateTokens(m.content) + 4, 0);
  if (messages.length === 0 || tokenTotal(messages) <= budget) return messages;

  const result = [...messages];
  // Drop oldest non-system turns first (keep system + latest user turn).
  while (result.length > 2 && tokenTotal(result) > budget) {
    const idx = result.findIndex((_m, i) => i > 0 && i < result.length - 1);
    if (idx === -1) break;
    result.splice(idx, 1);
  }
  // Still over: truncate the system message tail (RAG/attachment context).
  if (tokenTotal(result) > budget && result[0]?.role === 'system') {
    const overhead =
      result.slice(1).reduce((sum, m) => sum + estimateTokens(m.content) + 4, 0) + 64;
    const sysBudgetTokens = Math.max(64, budget - overhead);
    const sys = result[0].content;
    // ~4 chars/token is the generous Latin estimate; Urdu packs tighter, so
    // char-budgeting at 3.2 chars/token stays conservative for both scripts.
    const maxChars = Math.max(256, Math.floor(sysBudgetTokens * 3.2));
    if (sys.length > maxChars) {
      result[0] = {
        role: 'system',
        content: `${sys.slice(0, maxChars)}\n[...truncated to fit context window...]`,
      };
    }
  }
  return result;
}

export interface ContextBudgetInput {
  systemText: string;
  pinnedSourcesText: string;
  ragText: string;
  attachmentsText: string;
  historyText: string;
  currentPromptText: string;
  reservedOutputTokens: number;
  maxContextTokens: number;
}

export function computeContextBudget(input: ContextBudgetInput): ContextBudgetSnapshot {
  const systemTokens = estimateTokens(input.systemText);
  const pinnedTokens = estimateTokens(input.pinnedSourcesText);
  const ragTokens = estimateTokens(input.ragText);
  const attachTokens = estimateTokens(input.attachmentsText);
  const historyTokens = estimateTokens(input.historyText) + estimateTokens(input.currentPromptText);
  const reserved = Math.max(64, input.reservedOutputTokens);

  const usedTokens =
    systemTokens + pinnedTokens + ragTokens + attachTokens + historyTokens + reserved;
  const maxTokens = Math.max(512, input.maxContextTokens);
  const usedPercent = Math.min(100, Math.round((usedTokens / maxTokens) * 100));

  return {
    usedTokens,
    maxTokens,
    usedPercent,
    buckets: [
      { id: 'system', label: 'System Rules', tokens: systemTokens, color: 'neutral' },
      { id: 'pinned', label: '@ Pinned Sources', tokens: pinnedTokens, color: 'purple' },
      { id: 'rag', label: 'KB & ERP Context', tokens: ragTokens + attachTokens, color: 'lime' },
      { id: 'history', label: 'Chat History & Prompt', tokens: historyTokens, color: 'accent' },
      { id: 'output', label: 'Output Reserve', tokens: reserved, color: 'amber' },
    ],
  };
}
