import { useEffect, useState } from 'react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export type PlatformKind = 'android' | 'ios' | 'desktop';

/** Explicit install lifecycle — UI must not confuse a guide with installation. */
export type PwaInstallState =
  | 'installed'
  | 'installable'
  | 'guide-required'
  | 'insecure-origin'
  | 'unsupported';

export interface PwaStatus {
  platform: PlatformKind;
  isMobile: boolean;
  viewportClass: 'mobile' | 'tablet' | 'desktop';
  isStandalone: boolean;
  isSecureContext: boolean;
  canPromptInstall: boolean;
  installState: PwaInstallState;
  installStateLabel: string;
  swRegistered: boolean;
  swUpdateWaiting: boolean;
  installOutcome: 'accepted' | 'dismissed' | null;
}

interface WindowWithInstallCache extends Window {
  __localmindDeferredInstallPrompt?: BeforeInstallPromptEvent | null;
}

let deferredPrompt: BeforeInstallPromptEvent | null = null;
let swRegisteredFlag = false;
let swUpdateWaitingFlag = false;
let lifecycleInitialized = false;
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
  if (typeof window === 'undefined' || lifecycleInitialized) return;
  lifecycleInitialized = true;

  const w = window as WindowWithInstallCache;
  if (w.__localmindDeferredInstallPrompt && !deferredPrompt) {
    deferredPrompt = w.__localmindDeferredInstallPrompt;
    w.__localmindDeferredInstallPrompt = null;
  }

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredPrompt = e as BeforeInstallPromptEvent;
    w.__localmindDeferredInstallPrompt = null;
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
      .then(async (registration) => {
        swRegisteredFlag = true;
        swUpdateWaitingFlag = Boolean(registration.waiting);
        notify();
        registration.addEventListener('updatefound', () => {
          const installing = registration.installing;
          installing?.addEventListener('statechange', () => {
            swUpdateWaitingFlag = Boolean(registration.waiting);
            notify();
          });
        });
        await navigator.serviceWorker.ready.catch(() => {});
        notify();
      })
      .catch(() => {
        swRegisteredFlag = false;
        notify();
      });
  }
}

function deriveInstallState(status: Omit<PwaStatus, 'installState' | 'installStateLabel'>): {
  installState: PwaInstallState;
  installStateLabel: string;
} {
  if (status.isStandalone) {
    return { installState: 'installed', installStateLabel: 'Installed App' };
  }
  if (!status.isSecureContext) {
    return { installState: 'insecure-origin', installStateLabel: 'Needs HTTPS or localhost' };
  }
  if (status.canPromptInstall) {
    return { installState: 'installable', installStateLabel: 'Installable — native prompt ready' };
  }
  if (status.platform === 'ios') {
    return { installState: 'guide-required', installStateLabel: 'Safari guide required' };
  }
  // No deferred prompt YET does not mean unsupported: on HTTPS Chrome/Edge
  // the prompt appears after engagement criteria + SW activation. Label by
  // actual prerequisites so installable contexts never falsely say unsupported.
  if (status.isSecureContext && status.swRegistered) {
    return {
      installState: 'unsupported',
      installStateLabel: 'Install prompt pending — use browser ⋮ → Install app',
    };
  }
  return {
    installState: 'unsupported',
    installStateLabel: 'Open in Chrome/Edge over HTTPS to install',
  };
}

export async function triggerNativePwaInstall(): Promise<'accepted' | 'dismissed' | 'unavailable'> {
  const w = typeof window !== 'undefined' ? (window as WindowWithInstallCache) : null;
  if (!deferredPrompt && w?.__localmindDeferredInstallPrompt) {
    deferredPrompt = w.__localmindDeferredInstallPrompt;
    w.__localmindDeferredInstallPrompt = null;
  }
  if (!deferredPrompt) return 'unavailable';
  const promptEvent = deferredPrompt;
  // A deferred prompt is single-use in Chromium. Clear it before awaiting so
  // a second click can never replay stale state.
  deferredPrompt = null;
  if (w) w.__localmindDeferredInstallPrompt = null;
  notify();
  await promptEvent.prompt();
  const choice = await promptEvent.userChoice;
  outcomeState = choice.outcome;
  notify();
  return choice.outcome;
}

export async function applyWaitingServiceWorkerUpdate(): Promise<boolean> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return false;
  const registration = await navigator.serviceWorker.getRegistration().catch(() => undefined);
  if (!registration?.waiting) return false;
  registration.waiting.postMessage({ type: 'SKIP_WAITING' });
  return true;
}

export function usePwaStatus(): PwaStatus {
  const read = (): PwaStatus => {
    const { platform, isMobile, viewportClass } = detectPlatform();
    const base: Omit<PwaStatus, 'installState' | 'installStateLabel'> = {
      platform,
      isMobile,
      viewportClass,
      isStandalone: isAppInstalledStandalone(),
      isSecureContext: typeof window !== 'undefined' ? window.isSecureContext : true,
      canPromptInstall: deferredPrompt !== null,
      swRegistered: swRegisteredFlag,
      swUpdateWaiting: swUpdateWaitingFlag,
      installOutcome: outcomeState,
    };
    return { ...base, ...deriveInstallState(base) };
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
