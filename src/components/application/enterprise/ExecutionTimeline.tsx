import { RiCheckLine, RiErrorWarningLine, RiLoader4Line, RiSparkling2Line } from '@remixicon/react';
import type { ExecutionTaskStep } from '@/core/schemas';
import { Chip } from '@/components/base/badges/chip';
import { cx } from '@/utils/cx';

export interface ExecutionTimelineProps {
  title?: string;
  steps: ExecutionTaskStep[];
  className?: string;
}

/**
 * Open, clean-room AI Execution & Retrieval Activity Timeline.
 * Shows live deterministic fast-path steps, KB/ERP lookups, and runtime generation status.
 */
export function ExecutionTimeline({
  title = 'Execution Trace',
  steps,
  className,
}: ExecutionTimelineProps) {
  if (steps.length === 0) return null;

  return (
    <div
      className={cx(
        'rounded-2xl border border-border-button-default bg-background-secondary-default p-3.5 space-y-2.5',
        className
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-caption-1-semibold text-text-primary">
          <RiSparkling2Line className="size-3.5 text-accent-500" />
          {title}
        </span>
        <Chip variant="caption" color="soft" className="tabular-nums">
          {steps.filter((s) => s.status === 'done').length}/{steps.length} done
        </Chip>
      </div>

      <ol className="space-y-2 border-s border-separator-border ps-3 ms-1.5">
        {steps.map((step) => (
          <li key={step.id} className="relative flex items-start justify-between gap-2 text-caption-1-regular">
            <div className="flex min-w-0 items-start gap-2">
              <span className="mt-0.5 inline-flex size-4 shrink-0 items-center justify-center rounded-full">
                {step.status === 'done' && (
                  <RiCheckLine className="size-3.5 text-status-lime-text" />
                )}
                {step.status === 'running' && (
                  <RiLoader4Line className="size-3.5 animate-spin text-accent-500" />
                )}
                {step.status === 'error' && (
                  <RiErrorWarningLine className="size-3.5 text-status-rose-text" />
                )}
                {step.status === 'pending' && (
                  <span className="size-1.5 rounded-full bg-text-tertiary" />
                )}
              </span>
              <div className="min-w-0">
                <p
                  className={cx(
                    'truncate text-caption-1-medium',
                    step.status === 'running' ? 'text-text-primary' : 'text-text-secondary'
                  )}
                >
                  {step.label}
                </p>
                {step.detail && (
                  <p className="truncate text-caption-2-regular text-text-tertiary">{step.detail}</p>
                )}
              </div>
            </div>
            {typeof step.durationMs === 'number' && (
              <span className="shrink-0 font-mono text-caption-2-regular text-text-tertiary tabular-nums">
                {step.durationMs} ms
              </span>
            )}
          </li>
        ))}
      </ol>
    </div>
  );
}
