import { useRef, type TouchEventHandler } from 'react';

export interface UseSwipeOptions {
  onSwipeLeft?: () => void;
  onSwipeRight?: () => void;
  onSwipeDown?: () => void;
  onSwipeUp?: () => void;
  /** Minimum pixel distance before triggering swipe (default: 56px). */
  threshold?: number;
  /** Require swipe-right gestures to start within 44px of left screen edge. */
  edgeRightOnly?: boolean;
  /** Disable hook dynamically without detaching props. */
  disabled?: boolean;
}

interface TouchPoint {
  x: number;
  y: number;
  time: number;
  ignored: boolean;
}

function isInteractiveOrHorizontalScroll(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  if (target.closest('[data-no-swipe="true"]')) return true;
  if (target.closest('input[type="range"], textarea, pre, code')) return true;
  return false;
}

/**
 * Lightweight native-feel touch swipe recognizer with axis-locking so
 * normal vertical scrolling is never interrupted.
 */
export function useSwipe(options: UseSwipeOptions): {
  onTouchStart: TouchEventHandler<HTMLElement>;
  onTouchEnd: TouchEventHandler<HTMLElement>;
} {
  const startRef = useRef<TouchPoint | null>(null);
  const threshold = options.threshold ?? 56;

  const onTouchStart: TouchEventHandler<HTMLElement> = (e) => {
    if (options.disabled || e.touches.length !== 1) {
      startRef.current = null;
      return;
    }
    const touch = e.touches[0];
    startRef.current = {
      x: touch.clientX,
      y: touch.clientY,
      time: performance.now(),
      ignored: isInteractiveOrHorizontalScroll(e.target),
    };
  };

  const onTouchEnd: TouchEventHandler<HTMLElement> = (e) => {
    const start = startRef.current;
    startRef.current = null;
    if (!start || start.ignored || e.changedTouches.length !== 1) return;

    const elapsed = performance.now() - start.time;
    if (elapsed > 650) return;

    const touch = e.changedTouches[0];
    const dx = touch.clientX - start.x;
    const dy = touch.clientY - start.y;
    const absX = Math.abs(dx);
    const absY = Math.abs(dy);

    // Horizontal swipe requires clear horizontal dominance (1.4x vertical motion)
    if (absX >= threshold && absX > absY * 1.4) {
      if (dx > 0) {
        if (!options.edgeRightOnly || start.x <= 48) {
          options.onSwipeRight?.();
        }
      } else {
        options.onSwipeLeft?.();
      }
      return;
    }

    // Vertical swipe requires clear vertical dominance
    if (absY >= threshold && absY > absX * 1.5) {
      if (dy > 0) {
        options.onSwipeDown?.();
      } else {
        options.onSwipeUp?.();
      }
    }
  };

  return { onTouchStart, onTouchEnd };
}
