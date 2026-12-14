import { useEffect, useState } from 'react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export type PlatformKind = 'android' | 'ios' | 'desktop';

export interface PwaStatus {
  platform: PlatformKind;
  isMobile: boolean;
  isStandalone: boolean;
  isSecureContext: boolean;
  canPromptInstall: boolean;
  swRegistered: boolean;
  installOutcome: 'accepted' | 'dismissed' | null;
}

let deferredPrompt: BeforeInstallPromptEvent | null = null;
let swRegisteredFlag = false;
let outcomeState: 'accepted' | 'dismissed' | null = null;
const listeners = new Set<() => void>();

function notify() {
  for (const fn of listeners) fn();
}

export function detectPlatform(): { platform: PlatformKind; isMobile: boolean } {
  if (typeof navigator === 'undefined') {
    return { platform: 'desktop', isMobile: false };
  }
  const ua = navigator.userAgent || '';
  const isIOS =
    /iPad|iPhone|iPod/.test(ua) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  if (isIOS) return { platform: 'ios', isMobile: true };

  const isAndroid = /Android/i.test(ua);
  if (isAndroid) return { platform: 'android', isMobile: true };

  const narrowTouch =
    typeof window !== 'undefined' &&
    window.matchMedia?.('(pointer: coarse)').matches &&
    window.innerWidth <= 900;
  return { platform: 'desktop', isMobile: Boolean(narrowTouch) };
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

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredPrompt = e as BeforeInstallPromptEvent;
    notify();
  });

  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    outcomeState = 'accepted';
    notify();
  });

  if ('serviceWorker' in navigator && window.isSecureContext) {
    navigator.serviceWorker
      .register('./sw.js', { scope: './' })
      .then(() => {
        swRegisteredFlag = true;
        notify();
      })
      .catch(() => {
        swRegisteredFlag = false;
      });
  }
}

export async function triggerNativePwaInstall(): Promise<'accepted' | 'dismissed' | 'unavailable'> {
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
    const { platform, isMobile } = detectPlatform();
    return {
      platform,
      isMobile,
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
