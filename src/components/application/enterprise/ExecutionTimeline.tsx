import { useState } from 'react';
import {
  RiArrowDownSLine,
  RiArrowRightSLine,
  RiCheckLine,
  RiErrorWarningLine,
  RiLoader4Line,
  RiSparkling2Line,
} from '@remixicon/react';
import type { ExecutionTaskStep } from '@/core/schemas';
import { cx } from '@/utils/cx';

export interface ExecutionTimelineProps {
  title?: string;
  steps: ExecutionTaskStep[];
  className?: string;
  defaultExpanded?: boolean;
}

/**
 * Lightweight collapsible AI Execution & Retrieval Activity Trace.
 * Renders cleanly without heavy nested borders inside the open assistant message flow.
 */
export function ExecutionTimeline({
  title = 'Execution Trace',
  steps,
  className,
  defaultExpanded = false,
}: ExecutionTimelineProps) {
  const [expanded, setExpanded] = useState(defaultExpanded);
  if (steps.length === 0) return null;

  const doneCount = steps.filter((s) => s.status === 'done').length;
  const activeStep = steps.find((s) => s.status === 'running');
  const errorStep = steps.find((s) => s.status === 'error');

  return (
    <div className={cx('space-y-1.5', className)}>
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        aria-expanded={expanded}
        className="inline-flex max-w-full items-center gap-1.5 rounded-lg bg-background-secondary-default px-2.5 py-1 text-caption-1-medium text-text-secondary transition hover:bg-background-secondary-hover hover:text-text-primary"
      >
        {activeStep ? (
          <RiLoader4Line className="size-3.5 shrink-0 animate-spin text-accent-500" />
        ) : errorStep ? (
          <RiErrorWarningLine className="size-3.5 shrink-0 text-status-rose-text" />
        ) : (
          <RiSparkling2Line className="size-3.5 shrink-0 text-accent-500" />
        )}
        <span className="truncate">
          {title}
          {activeStep ? ` · ${activeStep.label}` : ''}
        </span>
        <span className="shrink-0 font-mono text-caption-2-semibold text-text-tertiary tabular-nums">
          {doneCount}/{steps.length}
        </span>
        {expanded ? (
          <RiArrowDownSLine className="size-3.5 shrink-0 opacity-75" />
        ) : (
          <RiArrowRightSLine className="size-3.5 shrink-0 opacity-75" />
        )}
      </button>

      {expanded && (
        <ol className="ms-1.5 space-y-1.5 border-s border-separator-border ps-3 py-0.5">
          {steps.map((step) => (
            <li
              key={step.id}
              className="relative flex items-start justify-between gap-2 text-caption-1-regular"
            >
              <div className="flex min-w-0 items-start gap-2">
                <span className="mt-0.5 inline-flex size-4 shrink-0 items-center justify-center">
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
                    <p className="truncate text-caption-2-regular text-text-tertiary">
                      {step.detail}
                    </p>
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
      )}
    </div>
  );
}
