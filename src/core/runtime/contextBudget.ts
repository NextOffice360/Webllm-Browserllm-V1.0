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
