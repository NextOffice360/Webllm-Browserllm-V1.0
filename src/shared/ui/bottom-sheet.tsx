import { useEffect, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { cx } from '@/utils/cx';
import { useSwipe } from '@/shared/hooks/useSwipe';

export interface BottomSheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: ReactNode;
  headerRight?: ReactNode;
  /** 'sheet' slides up on mobile & slides in from right on desktop; 'left-drawer' slides from left. */
  variant?: 'sheet' | 'left-drawer';
  className?: string;
}

/**
 * Native PWA Bottom Sheet (mobile) / Side Panel (desktop) with backdrop blur,
 * Escape support, drag handle, and touch swipe-to-dismiss.
 */
export function BottomSheet({
  open,
  onClose,
  title,
  subtitle,
  children,
  headerRight,
  variant = 'sheet',
  className,
}: BottomSheetProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const swipeHandlers = useSwipe({
    disabled: !open,
    threshold: 48,
    onSwipeDown: variant === 'sheet' ? onClose : undefined,
    onSwipeRight: variant === 'sheet' ? onClose : undefined,
    onSwipeLeft: variant === 'left-drawer' ? onClose : undefined,
  });

  if (!open) return null;

  return (
    <div
      data-composer-sheet="true"
      className="fixed inset-0 z-50 flex items-end justify-center md:items-stretch md:justify-end"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      {/* Dimmed backdrop */}
      <button
        type="button"
        aria-label="Close panel"
        onClick={onClose}
        className="fixed inset-0 bg-black/55 backdrop-blur-[2px] transition-opacity"
      />

      {/* Sheet / Drawer surface */}
      <div
        {...swipeHandlers}
        className={cx(
          'relative z-10 flex flex-col bg-background-primary-default text-text-primary border border-border-button-default shadow-2xl overflow-hidden',
          variant === 'left-drawer'
            ? 'fixed inset-y-0 left-0 w-[86vw] max-w-[340px] rounded-r-2xl md:rounded-r-2xl pb-safe'
            : 'w-full max-h-[86dvh] rounded-t-3xl md:max-h-none md:h-full md:w-[440px] md:rounded-none md:rounded-l-2xl pb-safe',
          className,
        )}
      >
        {/* Mobile drag handle (sheet only) */}
        {variant === 'sheet' && (
          <div className="md:hidden flex justify-center pt-2.5 pb-1 shrink-0">
            <span className="h-1.5 w-11 rounded-full bg-border-button-default" aria-hidden />
          </div>
        )}

        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-separator-border bg-background-secondary-default/75 shrink-0">
          <div className="min-w-0">
            <h2 className="text-body-semibold sm:text-title-2-semibold text-text-primary truncate">{title}</h2>
            {subtitle && (
              <p className="text-caption-1-regular text-text-secondary truncate mt-0.5">{subtitle}</p>
            )}
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {headerRight}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="p-2 rounded-xl bg-background-secondary-default hover:bg-background-secondary-hover text-text-primary border border-border-button-default transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Scrollable body */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 space-y-4">
          {children}
        </div>
      </div>
    </div>
  );
}
