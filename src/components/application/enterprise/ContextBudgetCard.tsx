import { useState } from 'react';
import { RiArrowDownSLine, RiCpuLine, RiDatabase2Line } from '@remixicon/react';
import type { ContextBudgetSnapshot, ContextBucketItem } from '@/core/schemas';
import { Chip } from '@/components/base/badges/chip';
import { cx } from '@/utils/cx';

const BUCKET_BAR_CLASS: Record<ContextBucketItem['color'], string> = {
  neutral: 'bg-text-tertiary',
  purple: 'bg-status-purple-text',
  lime: 'bg-status-lime-text',
  accent: 'bg-accent-500',
  amber: 'bg-status-yellow-text',
};

const BUCKET_DOT_CLASS: Record<ContextBucketItem['color'], string> = {
  neutral: 'bg-text-tertiary',
  purple: 'bg-status-purple-text',
  lime: 'bg-status-lime-text',
  accent: 'bg-accent-500',
  amber: 'bg-status-yellow-text',
};

export interface ContextBudgetCardProps {
  snapshot: ContextBudgetSnapshot;
  runtimeLabel: string;
  compact?: boolean;
  className?: string;
}

/**
 * Open, clean-room Context Window & Token Allocation Budget card.
 * Visualizes live estimated token consumption across system prompt, @ pinned sources,
 * KB/ERP RAG, history, and reserved output capacity.
 */
export function ContextBudgetCard({
  snapshot,
  runtimeLabel,
  compact = false,
  className,
}: ContextBudgetCardProps) {
  const [expanded, setExpanded] = useState(!compact);

  const statusColor =
    snapshot.usedPercent >= 85 ? 'rose' : snapshot.usedPercent >= 65 ? 'yellow' : 'lime';
  const freeTokens = Math.max(0, snapshot.maxTokens - snapshot.usedTokens);

  return (
    <section
      aria-label="Context Window Allocation"
      className={cx(
        'rounded-2xl border border-border-button-default bg-background-primary-default p-3.5 shadow-xs transition-colors',
        className
      )}
    >
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        aria-expanded={expanded}
        className="flex w-full items-center justify-between gap-2 text-start outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring rounded-lg"
      >
        <div className="flex min-w-0 items-center gap-2">
          <span className="inline-flex size-7 shrink-0 items-center justify-center rounded-xl bg-accent-500/12 text-accent-500">
            <RiCpuLine className="size-4" />
          </span>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="text-body-2-semibold text-text-primary">Context Window</span>
              <Chip variant="caption" color={statusColor} className="tabular-nums">
                {snapshot.usedPercent}%
              </Chip>
            </div>
            <p className="truncate text-caption-2-regular text-text-tertiary">
              {runtimeLabel} · {snapshot.usedTokens.toLocaleString()} /{' '}
              {snapshot.maxTokens.toLocaleString()} est. tokens
            </p>
          </div>
        </div>
        <RiArrowDownSLine
          className={cx(
            'size-4 shrink-0 text-text-tertiary transition-transform duration-200',
            expanded && 'rotate-180'
          )}
        />
      </button>

      {/* Segmented multi-bucket bar */}
      <div
        role="img"
        aria-label={`Context usage ${snapshot.usedPercent}%`}
        className="mt-2.5 flex h-2 w-full overflow-hidden rounded-full bg-background-tertiary-default"
      >
        {snapshot.buckets.map((b) => {
          const widthPct = Math.max(0, (b.tokens / snapshot.maxTokens) * 100);
          if (widthPct <= 0.3) return null;
          return (
            <div
              key={b.id}
              title={`${b.label}: ${b.tokens.toLocaleString()} tokens`}
              className={cx('h-full transition-all duration-300', BUCKET_BAR_CLASS[b.color])}
              style={{ width: `${widthPct}%` }}
            />
          );
        })}
      </div>

      {expanded && (
        <div className="mt-3 space-y-1.5 border-t border-separator-border pt-2.5">
          {snapshot.buckets.map((b) => (
            <div
              key={b.id}
              className="flex items-center justify-between gap-2 text-caption-1-regular"
            >
              <span className="inline-flex items-center gap-2 text-text-secondary">
                <span className={cx('size-2 shrink-0 rounded-full', BUCKET_DOT_CLASS[b.color])} />
                {b.label}
              </span>
              <span className="font-mono text-caption-1-medium text-text-primary tabular-nums">
                {b.tokens.toLocaleString()}
              </span>
            </div>
          ))}
          <div className="flex items-center justify-between gap-2 border-t border-separator-border pt-1.5 text-caption-1-medium">
            <span className="inline-flex items-center gap-1.5 text-text-tertiary">
              <RiDatabase2Line className="size-3.5" />
              Free headroom
            </span>
            <span className="font-mono text-text-secondary tabular-nums">
              {freeTokens.toLocaleString()} tokens
            </span>
          </div>
        </div>
      )}
    </section>
  );
}
