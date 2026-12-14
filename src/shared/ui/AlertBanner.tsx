import type { ReactNode } from 'react';
import {
  RiAlertLine,
  RiCheckboxCircleLine,
  RiErrorWarningLine,
  RiInformationLine,
} from '@remixicon/react';
import { CloseButton } from '@/shared/ui/boardui/close-button';
import { cx } from '@/utils/cx';

export type AlertTone = 'info' | 'success' | 'warning' | 'error';

const ALERT_STYLES: Record<AlertTone, { wrap: string; iconColor: string; Icon: typeof RiInformationLine }> = {
  info: {
    wrap: 'border-accent-500/35 bg-accent-500/8 text-text-primary',
    iconColor: 'text-accent-500',
    Icon: RiInformationLine,
  },
  success: {
    wrap: 'border-emerald-500/35 bg-emerald-500/10 text-text-primary',
    iconColor: 'text-emerald-500',
    Icon: RiCheckboxCircleLine,
  },
  warning: {
    wrap: 'border-amber-500/40 bg-amber-500/10 text-text-primary',
    iconColor: 'text-amber-500',
    Icon: RiAlertLine,
  },
  error: {
    wrap: 'border-red-500/40 bg-red-500/10 text-text-primary',
    iconColor: 'text-red-500',
    Icon: RiErrorWarningLine,
  },
};

export interface AlertBannerProps {
  tone?: AlertTone;
  title: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  onDismiss?: () => void;
  className?: string;
}

/**
 * Enterprise contextual color-coded Alert Banner (Info, Success, Warning, Error).
 */
export function AlertBanner({
  tone = 'info',
  title,
  description,
  action,
  onDismiss,
  className,
}: AlertBannerProps) {
  const cfg = ALERT_STYLES[tone];
  const Icon = cfg.Icon;

  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className={cx(
        'flex flex-wrap items-start justify-between gap-2.5 rounded-2xl border px-3.5 py-2.5',
        cfg.wrap,
        className
      )}
    >
      <div className="flex min-w-0 flex-1 items-start gap-2.5">
        <Icon className={cx('mt-0.5 size-4.5 shrink-0', cfg.iconColor)} aria-hidden />
        <div className="min-w-0 flex-1 space-y-0.5">
          <div className="text-caption-1-semibold text-text-primary">{title}</div>
          {description && (
            <div className="text-caption-1-regular text-text-secondary break-words">{description}</div>
          )}
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-1.5">
        {action}
        {onDismiss && <CloseButton size="xs" aria-label="Dismiss" onClick={onDismiss} />}
      </div>
    </div>
  );
}
