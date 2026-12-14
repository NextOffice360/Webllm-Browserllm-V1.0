import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent,
  type ReactNode,
} from 'react';
import { Label as AriaLabel, Meter as AriaMeter } from 'react-aria-components';
import type { MeterProps as AriaMeterProps } from 'react-aria-components';
import { ProgressTrack, type ProgressSize } from '@/shared/ui/boardui/progress';
import { cx, sortCx } from '@/utils/cx';

export type MeterTone = 'accent' | 'success' | 'warning' | 'error';
export type MeterVariant = 'bar' | 'dashes';

const tones = sortCx({
  accent: 'text-accent-500',
  success: 'text-emerald-500',
  warning: 'text-amber-500',
  error: 'text-red-500',
});

export interface MeterProps extends Omit<AriaMeterProps, 'children' | 'className'> {
  label?: ReactNode;
  showValueLabel?: boolean;
  description?: ReactNode;
  tone?: MeterTone;
  variant?: MeterVariant;
  size?: ProgressSize;
  onHoverValueChange?: (value: number | null) => void;
  className?: string;
}

const DASH = 4;
const DASH_GAP = 4;
const DASH_HEIGHTS: Record<ProgressSize, number> = { sm: 12, md: 16, lg: 20 };
const POINTER_AWAY = '-9999';
const REACH = 'max(0, 1 - max(var(--pointer) - var(--dash), var(--dash) - var(--pointer)) / 44)';
const RISE = `1 calc(1 + 0.5 * ${REACH} * ${REACH})`;

function dashMask(height: number): CSSProperties {
  const tile = `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='${DASH + DASH_GAP}' height='${height}'%3E%3Crect width='${DASH}' height='${height}' rx='${DASH / 2}'/%3E%3C/svg%3E")`;
  const size = `${DASH + DASH_GAP}px ${height}px`;
  return {
    maskImage: tile,
    maskSize: size,
    maskRepeat: 'space no-repeat',
    WebkitMaskImage: tile,
    WebkitMaskSize: size,
    WebkitMaskRepeat: 'space no-repeat',
  };
}

function DashTrack({
  percentage,
  size,
  onHoverLevelChange,
  className,
}: {
  percentage: number;
  size: ProgressSize;
  onHoverLevelChange?: (level: number | null) => void;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const mirrored = useRef(false);
  const rising = useRef(false);
  const hovered = useRef<number | null>(null);
  const [width, setWidth] = useState<number | null>(null);

  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const level = Math.min(100, Math.max(0, percentage));
  const height = DASH_HEIGHTS[size];
  const count = width === null ? 0 : Math.max(1, Math.floor((width + DASH_GAP) / (DASH + DASH_GAP)));
  const pitch = width !== null && count > 1 ? (width - DASH) / (count - 1) : 0;
  const lit =
    level <= 0
      ? 0
      : level >= 100
        ? count
        : Math.min(count - 1, Math.max(1, Math.round((level / 100) * count)));

  const levelAt = (index: number) =>
    index < lit ? ((index + 1) / lit) * level : level + ((index - lit + 1) / (count - lit)) * (100 - level);

  const report = (index: number | null) => {
    if (index === hovered.current) return;
    hovered.current = index;
    onHoverLevelChange?.(index === null ? null : levelAt(index));
  };
  const follow = (event: PointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const x = mirrored.current ? box.right - event.clientX : event.clientX - box.left;
    if (rising.current) event.currentTarget.style.setProperty('--pointer', x.toFixed(1));
    if (count > 0) report(pitch > 0 ? Math.min(count - 1, Math.max(0, Math.round((x - DASH / 2) / pitch))) : 0);
  };
  const enter = (event: PointerEvent<HTMLDivElement>) => {
    rising.current = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    mirrored.current = getComputedStyle(event.currentTarget).direction === 'rtl';
    follow(event);
  };
  const leave = (event: PointerEvent<HTMLDivElement>) => {
    event.currentTarget.style.setProperty('--pointer', POINTER_AWAY);
    report(null);
  };

  let dashes: ReactNode;
  if (width === null) {
    const mask = dashMask(height);
    const layer = 'absolute inset-y-0 left-0 w-[calc(100%+4px)]';
    dashes = (
      <span className="absolute inset-0 overflow-hidden">
        <span className={cx(layer, 'bg-border-button-default')} style={mask} />
        <span className={cx(layer, 'bg-current')} style={{ ...mask, clipPath: `inset(0 ${100 - level}% 0 0)` }} />
      </span>
    );
  } else {
    const ratio = window.devicePixelRatio || 1;
    dashes = Array.from({ length: count }, (_, index) => {
      const left = Math.round(index * pitch * ratio) / ratio;
      return (
        <span
          key={index}
          className={cx(
            'absolute bottom-0 origin-bottom rounded-full transition-[scale,background-color] duration-200 ease-out',
            index < lit ? 'bg-current' : 'bg-border-button-default'
          )}
          style={{ left, width: DASH, height, scale: RISE, '--dash': left + DASH / 2 } as CSSProperties}
        />
      );
    });
  }

  return (
    <div
      ref={ref}
      aria-hidden
      className={cx('relative w-full before:absolute before:inset-x-0 before:-inset-y-2 rtl:-scale-x-100', className)}
      style={{ height, '--pointer': POINTER_AWAY } as CSSProperties}
      onPointerEnter={enter}
      onPointerMove={follow}
      onPointerLeave={leave}
      onPointerCancel={leave}
    >
      {dashes}
    </div>
  );
}

export function Meter({
  label,
  showValueLabel,
  description,
  tone = 'accent',
  variant = 'bar',
  size = 'md',
  onHoverValueChange,
  className,
  ...props
}: MeterProps) {
  const showValue = showValueLabel ?? label != null;
  const { minValue = 0, maxValue = 100 } = props;
  return (
    <AriaMeter {...props} className={cx('flex w-full flex-col gap-1.5', className)}>
      {({ percentage, valueText }) => (
        <>
          {label != null || showValue ? (
            <div className="flex items-baseline justify-between gap-3">
              {label != null ? (
                <AriaLabel className="min-w-0 truncate text-caption-1-semibold text-text-primary">
                  {label}
                </AriaLabel>
              ) : (
                <span />
              )}
              {showValue ? (
                <span className="shrink-0 text-caption-1-semibold text-text-secondary tabular-nums">
                  {valueText}
                </span>
              ) : null}
            </div>
          ) : null}
          {variant === 'dashes' ? (
            <DashTrack
              percentage={percentage}
              size={size}
              className={tones[tone]}
              onHoverLevelChange={
                onHoverValueChange &&
                ((level) =>
                  onHoverValueChange(
                    level === null ? null : minValue + (level / 100) * (maxValue - minValue)
                  ))
              }
            />
          ) : (
            <ProgressTrack percentage={percentage} size={size} className={tones[tone]} />
          )}
          {description ? (
            <span className="text-caption-2-medium text-text-secondary">{description}</span>
          ) : null}
        </>
      )}
    </AriaMeter>
  );
}
