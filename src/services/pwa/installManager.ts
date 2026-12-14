import { useEffect, useState } from 'react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export type PlatformKind = 'android' | 'ios' | 'desktop';

export interface PwaStatus {
  platform: PlatformKind;
  isMobile: boolean;
  viewportClass: 'mobile' | 'tablet' | 'desktop';
  isStandalone: boolean;
  isSecureContext: boolean;
  canPromptInstall: boolean;
  swRegistered: boolean;
  installOutcome: 'accepted' | 'dismissed' | null;
}

interface WindowWithInstallCache extends Window {
  __localmindDeferredInstallPrompt?: BeforeInstallPromptEvent | null;
}

let deferredPrompt: BeforeInstallPromptEvent | null = null;
let swRegisteredFlag = false;
let outcomeState: 'accepted' | 'dismissed' | null = null;
const listeners = new Set<() => void>();

function notify() {
  for (const fn of listeners) fn();
}

export function detectPlatform(): {
  platform: PlatformKind;
  isMobile: boolean;
  viewportClass: 'mobile' | 'tablet' | 'desktop';
} {
  const w = typeof window !== 'undefined' ? window.innerWidth : 1280;
  const viewportClass: 'mobile' | 'tablet' | 'desktop' =
    w < 640 ? 'mobile' : w < 1024 ? 'tablet' : 'desktop';

  if (typeof navigator === 'undefined') {
    return { platform: 'desktop', isMobile: false, viewportClass };
  }
  const ua = navigator.userAgent || '';
  const isIOS =
    /iPad|iPhone|iPod/.test(ua) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  if (isIOS) return { platform: 'ios', isMobile: true, viewportClass };

  const isAndroid = /Android/i.test(ua);
  if (isAndroid) return { platform: 'android', isMobile: true, viewportClass };

  const narrowTouch =
    typeof window !== 'undefined' &&
    ((window.matchMedia?.('(pointer: coarse)').matches && w <= 900) || w < 640);
  return { platform: 'desktop', isMobile: Boolean(narrowTouch), viewportClass };
}

export function isAppInstalledStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  return (
    Boolean(nav.standalone) ||
    window.matchMedia?.('(display-mode: standalone)').matches ||
    window.matchMedia?.('(display-mode: minimal-ui)').matches
  );
}

/**
 * Registers the PWA service worker and listens for Chrome/Android's
 * `beforeinstallprompt` event so the UI can trigger native app installation.
 */
export function initPwaLifecycle(): void {
  if (typeof window === 'undefined') return;

  const w = window as WindowWithInstallCache;
  if (w.__localmindDeferredInstallPrompt && !deferredPrompt) {
    deferredPrompt = w.__localmindDeferredInstallPrompt;
    w.__localmindDeferredInstallPrompt = null;
  }

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredPrompt = e as BeforeInstallPromptEvent;
    notify();
  });

  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    w.__localmindDeferredInstallPrompt = null;
    outcomeState = 'accepted';
    notify();
  });

  if ('serviceWorker' in navigator && window.isSecureContext) {
    navigator.serviceWorker
      .register('./sw.js', { scope: './' })
      .then(async () => {
        swRegisteredFlag = true;
        notify();
        await navigator.serviceWorker.ready.catch(() => {});
        notify();
      })
      .catch(() => {
        swRegisteredFlag = false;
      });
  }
}

export async function triggerNativePwaInstall(): Promise<'accepted' | 'dismissed' | 'unavailable'> {
  const w = typeof window !== 'undefined' ? (window as WindowWithInstallCache) : null;
  if (!deferredPrompt && w?.__localmindDeferredInstallPrompt) {
    deferredPrompt = w.__localmindDeferredInstallPrompt;
    w.__localmindDeferredInstallPrompt = null;
  }
  if (!deferredPrompt) return 'unavailable';
  await deferredPrompt.prompt();
  const choice = await deferredPrompt.userChoice;
  outcomeState = choice.outcome;
  if (choice.outcome === 'accepted') {
    deferredPrompt = null;
  }
  notify();
  return choice.outcome;
}

export function usePwaStatus(): PwaStatus {
  const read = (): PwaStatus => {
    const { platform, isMobile, viewportClass } = detectPlatform();
    return {
      platform,
      isMobile,
      viewportClass,
      isStandalone: isAppInstalledStandalone(),
      isSecureContext: typeof window !== 'undefined' ? window.isSecureContext : true,
      canPromptInstall: deferredPrompt !== null,
      swRegistered: swRegisteredFlag,
      installOutcome: outcomeState,
    };
  };

  const [status, setStatus] = useState<PwaStatus>(read);

  useEffect(() => {
    const update = () => setStatus(read());
    listeners.add(update);
    window.addEventListener('resize', update);
    return () => {
      listeners.delete(update);
      window.removeEventListener('resize', update);
    };
  }, []);

  return status;
}
