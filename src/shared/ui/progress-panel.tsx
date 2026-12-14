import { RiStopFill } from '@remixicon/react';
import { formatProgressDetails, type ProgressSnapshot } from '@/services/ai/progress';
import {
  AgentThinking,
  type AgentThinkingVariant,
} from '@/components/application/agent-thinking/agent-thinking';

interface ProgressPanelProps {
  progress: ProgressSnapshot | null;
  fallbackLabel: string;
  variant?: AgentThinkingVariant;
  stopLabel?: string;
  onStop?: () => void;
}

export function ProgressPanel({
  progress,
  fallbackLabel,
  variant = 'wave',
  stopLabel = 'Stop',
  onStop,
}: ProgressPanelProps) {
  const pct = progress ? Math.min(100, Math.max(0, progress.percent)) : 0;
  const remainingPct = Math.max(0, 100 - pct);
  const details = formatProgressDetails(progress);

  return (
    <div className="flex flex-col gap-2.5 rounded-2xl border border-border-button-default bg-background-secondary-default p-4 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <AgentThinking
          variant={variant}
          label={progress?.phaseLabel || fallbackLabel}
          tone="primary"
        />

        <div className="flex items-center gap-2.5">
          {progress && (
            <span className="font-mono text-body-2-semibold text-text-primary tabular-nums">
              {pct}% <span className="text-text-secondary font-normal">({remainingPct}% left)</span>
            </span>
          )}
          {onStop && (
            <button
              type="button"
              onClick={onStop}
              className="status-surface-err inline-flex min-h-[34px] items-center gap-1 rounded-xl border px-3 py-1 text-caption-1-semibold transition hover:brightness-95"
            >
              <RiStopFill className="size-3.5" />
              {stopLabel}
            </button>
          )}
        </div>
      </div>

      <div
        role="progressbar"
        aria-valuenow={pct}
        aria-valuemin={0}
        aria-valuemax={100}
        className="h-2.5 w-full overflow-hidden rounded-full bg-background-primary-default border border-separator-border"
      >
        <div
          className="h-full rounded-full bg-gradient-to-r from-accent-500 to-accent-400 transition-all duration-200"
          style={{ width: `${Math.max(pct, 3)}%` }}
        />
      </div>

      {details && (
        <div className="font-mono text-caption-1-medium text-text-secondary tabular-nums">
          {details}
        </div>
      )}
    </div>
  );
}
