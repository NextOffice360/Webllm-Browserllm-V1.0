import { cx } from '@/utils/cx';

export interface BenchmarkStageItem {
  id: string;
  label: string;
  valueLabel: string;
  ratio: number;
  tone?: 'accent' | 'lime' | 'purple' | 'yellow';
}

const TONE_FILL: Record<NonNullable<BenchmarkStageItem['tone']>, string> = {
  accent: 'bg-accent-500/20 border-accent-500/35 text-text-primary',
  lime: 'bg-status-lime-background border-status-lime-text/30 text-status-lime-text',
  purple: 'bg-status-purple-background border-status-purple-text/30 text-status-purple-text',
  yellow: 'bg-status-yellow-background border-status-yellow-text/30 text-status-yellow-text',
};

/**
 * Open, clean-room Horizontal Stage Comparison Pill Bars for runtime latencies,
 * document index share, and storage footprint.
 */
export function StageBenchmarkBars({
  title,
  subtitle,
  stages,
  className,
}: {
  title: string;
  subtitle?: string;
  stages: BenchmarkStageItem[];
  className?: string;
}) {
  return (
    <section
      className={cx(
        'rounded-2xl border border-border-button-default bg-background-primary-default p-4 shadow-xs space-y-3',
        className
      )}
    >
      <div>
        <h3 className="text-body-semibold text-text-primary">{title}</h3>
        {subtitle && <p className="text-caption-1-regular text-text-secondary">{subtitle}</p>}
      </div>

      <div className="space-y-2">
        {stages.map((s) => {
          const pct = Math.max(8, Math.min(100, Math.round(s.ratio * 100)));
          return (
            <div
              key={s.id}
              className="relative overflow-hidden rounded-xl bg-background-secondary-default px-3 py-2"
            >
              <div
                aria-hidden
                className={cx(
                  'absolute inset-y-0 start-0 rounded-xl border transition-all duration-300',
                  TONE_FILL[s.tone ?? 'accent']
                )}
                style={{ width: `${pct}%` }}
              />
              <div className="relative flex items-center justify-between gap-2 text-caption-1-medium">
                <span className="truncate text-text-primary">{s.label}</span>
                <span className="shrink-0 font-mono text-text-primary tabular-nums">
                  {s.valueLabel}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
