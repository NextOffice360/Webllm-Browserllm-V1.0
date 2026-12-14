import { useCallback, useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Cpu,
  Download,
  FolderOpen,
  Gauge,
  HardDrive,
  Languages,
  Mic,
  Plug,
  RefreshCw,
  Server,
  Smartphone,
  Sparkles,
  Unplug,
} from 'lucide-react';
import {
  ACCENT_THEMES,
  useAppSettings,
  type AccentThemeKey,
  type FontScalePreset,
} from '@/app/AppSettingsContext';
import { Accordion, AccordionItem } from '@/components/base/accordion/accordion';
import DeviceDiagnosticsPanel from '@/features/settings/DeviceDiagnosticsPanel';
import SetupDeployPanel from '@/features/settings/SetupDeployPanel';
import {
  ACTIVATE_LOCAL_SERVER_EVENT,
  pingLocalServerLatency,
  testLocalServerConnection,
  type LocalServerKind,
} from '@/services/ai/localServerClient';
import {
  disconnectModelVaultFolder,
  isFolderVaultSupported,
  linkModelVaultFolder,
  reconnectModelVaultFolder,
  scanVaultInventory,
  type VaultInventory,
} from '@/services/ai/modelVault';
import type { DeviceCapabilities, ResponseLengthPreset } from '@/services/ai/models';
import type { OcrLanguagePreset } from '@/services/media/documentParser';
import {
  getInstalledSpeechVoices,
  hasUrduTtsVoice,
  isNativeSpeechSupported,
  isNativeTranslatorSupported,
  speakText,
  stopSpeaking,
  VOICE_LANGUAGES,
  type InstalledVoiceInfo,
  type VoiceLanguageCode,
} from '@/services/media/voice';
import { buildEmbedIframeSnippet } from '@/services/plugin/erpBridge';
import {
  applyWaitingServiceWorkerUpdate,
  triggerNativePwaInstall,
  usePwaStatus,
} from '@/services/pwa/installManager';
import { AlertBanner } from '@/shared/ui/AlertBanner';
import { Chip } from '@/shared/ui/boardui/chip';
import { Meter } from '@/shared/ui/boardui/meter';
import { SegmentedControl, SegmentedControlItem } from '@/shared/ui/boardui/segmented-control';
import { Switch } from '@/shared/ui/boardui/switch';
import { toast } from '@/shared/ui/boardui/toast';
import { ThemeToggle } from '@/shared/ui/theme-toggle';

type SettingsTab = 'general' | 'engine' | 'plugin' | 'deploy';

interface SettingsHubViewProps {
  capabilities: DeviceCapabilities | null;
  heapStats: { usedMB: number | null; limitMB: number | null };
  onRefreshDiagnostics: () => void;
  onSyncMariaDB?: () => void;
  onOpenChat?: () => void;
}

export default function SettingsHubView({
  capabilities,
  heapStats,
  onRefreshDiagnostics,
  onSyncMariaDB,
  onOpenChat,
}: SettingsHubViewProps) {
  const {
    settings,
    updateSettings,
    updateLocalServer,
    resetSettings,
    exportSettingsJson,
    importSettingsJson,
  } = useAppSettings();
  const pwa = usePwaStatus();

  const [tab, setTab] = useState<SettingsTab>('general');
  const [testingServer, setTestingServer] = useState(false);
  const [pingingServer, setPingingServer] = useState(false);
  const [serverProbeMsg, setServerProbeMsg] = useState<string | null>(null);
  const [copiedEmbed, setCopiedEmbed] = useState(false);
  const [vault, setVault] = useState<VaultInventory | null>(null);
  const [scanningVault, setScanningVault] = useState(false);
  const [speechVoices, setSpeechVoices] = useState<InstalledVoiceInfo[]>(() =>
    getInstalledSpeechVoices()
  );

  useEffect(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const refreshVoices = () => setSpeechVoices(getInstalledSpeechVoices());
    refreshVoices();
    window.speechSynthesis.addEventListener?.('voiceschanged', refreshVoices);
    return () => {
      window.speechSynthesis.removeEventListener?.('voiceschanged', refreshVoices);
    };
  }, []);

  const serverModels = settings.localServer.availableModels ?? [];

  const refreshVault = useCallback(async () => {
    setScanningVault(true);
    try {
      const inv = await scanVaultInventory(capabilities?.shaderF16 ?? true);
      setVault(inv);
    } finally {
      setScanningVault(false);
    }
  }, [capabilities?.shaderF16]);

  useEffect(() => {
    if (tab === 'engine') {
      void refreshVault();
    }
  }, [tab, refreshVault]);

  const activateLiveServerInChat = () => {
    updateLocalServer({ enabled: true });
    localStorage.setItem('browser_ai_chat_model_mode', 'local-server');
    window.dispatchEvent(new CustomEvent(ACTIVATE_LOCAL_SERVER_EVENT));
    toast.success(`Live API active in Chat (${settings.localServer.modelName || 'Server'})`);
  };

  const handleTestServer = async () => {
    setTestingServer(true);
    setServerProbeMsg(null);
    const res = await testLocalServerConnection(settings.localServer);
    setTestingServer(false);
    setServerProbeMsg(res.message);
    if (res.ok) {
      const nextKind = res.detectedKind ?? settings.localServer.kind;
      const nextModel =
        res.models.length > 0 && !res.models.includes(settings.localServer.modelName)
          ? res.models[0]
          : settings.localServer.modelName;
      updateLocalServer({
        enabled: true,
        kind: nextKind,
        modelName: nextModel,
        availableModels: res.models,
      });
      localStorage.setItem('browser_ai_chat_model_mode', 'local-server');
      window.dispatchEvent(new CustomEvent(ACTIVATE_LOCAL_SERVER_EVENT));
      toast.success('Connected & activated in Chat!', { description: res.message });
    } else {
      toast.error('Connection failed', { description: res.message });
    }
  };

  const handleBenchmarkServer = async () => {
    setPingingServer(true);
    setServerProbeMsg('Measuring First-Token latency (TTFB)...');
    const res = await pingLocalServerLatency(settings.localServer);
    setPingingServer(false);
    if (res.ok) {
      const msg = `Live stream test OK · First token: ${res.ttfbMs} ms · Total: ${res.totalMs} ms`;
      setServerProbeMsg(msg);
      toast.success('Speed benchmark complete', { description: msg });
    } else {
      setServerProbeMsg(`Stream test failed: ${res.error}`);
      toast.error('Stream test failed', { description: res.error });
    }
  };

  const handleInstallPwa = async () => {
    const res = await triggerNativePwaInstall();
    if (res === 'accepted') {
      toast.success('App installed!', { description: 'LocalMind AI added to your device.' });
    } else if (res === 'dismissed') {
      toast.info('Install postponed', {
        description: 'The browser prompt was dismissed. Install again when Chrome/Edge offers it.',
      });
    } else if (res === 'unavailable') {
      toast.info(
        pwa.installState === 'guide-required'
          ? 'Use Safari Add to Home Screen'
          : 'Native prompt unavailable here',
        {
          description:
            pwa.installState === 'insecure-origin'
              ? 'Deploy/open over HTTPS or localhost, then install from Chrome/Edge.'
              : pwa.platform === 'ios'
                ? 'In Safari tap Share -> Add to Home Screen.'
                : 'Open Chrome/Edge over HTTPS, interact with the app, then use Install App/Add to Home screen.',
        }
      );
    }
  };

  const embedBase =
    typeof window !== 'undefined'
      ? `${window.location.origin}${window.location.pathname.replace(/index\.html$/, '')}`
      : 'https://your-domain.com/ai';
  const embedSnippet = buildEmbedIframeSnippet(embedBase);

  return (
    <div className="flex w-full flex-col gap-4 sm:gap-5">
      {/* Header & Section Switcher */}
      <section className="rounded-2xl border border-border-button-default bg-background-primary-default p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-title-2-semibold text-text-primary">
              Configuration, Voice, Speed &amp; Deployment
            </h2>
            <p className="mt-0.5 text-body-2-regular text-text-secondary">
              Standalone AI studio settings — configure Urdu voice, OCR, multi-thread speed, Ollama companion, and ERP embedding.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              resetSettings();
              toast.info('Settings restored to defaults');
            }}
            className="rounded-xl border border-border-button-default bg-background-secondary-default px-3 py-1.5 text-caption-1-semibold text-text-secondary hover:text-text-primary"
          >
            Reset Defaults
          </button>
        </div>

        <div className="mt-4 overflow-x-auto pb-1 no-scrollbar" data-no-swipe="true">
          <SegmentedControl
            selectedKeys={[tab]}
            onSelectionChange={(keys) => {
              const first = Array.from(keys)[0] as SettingsTab | undefined;
              if (first) setTab(first);
            }}
            aria-label="Settings categories"
          >
            <SegmentedControlItem id="general">General &amp; Voice</SegmentedControlItem>
            <SegmentedControlItem id="engine">AI Engine &amp; Speed</SegmentedControlItem>
            <SegmentedControlItem id="plugin">ERP Plugin Mode</SegmentedControlItem>
            <SegmentedControlItem id="deploy">Deploy &amp; Hardware</SegmentedControlItem>
          </SegmentedControl>
        </div>
      </section>

      {/* TAB 1: GENERAL, PWA, VOICE (URDU) & OCR */}
      {tab === 'general' && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {/* Native PWA Install & Platform Detection */}
          <section className="rounded-2xl border border-border-button-default bg-background-primary-default p-4 shadow-card sm:rounded-3xl sm:p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Smartphone className="size-5 text-accent-500" />
                <h3 className="text-headline-semibold text-text-primary">
                  Mobile App &amp; PWA Status
                </h3>
              </div>
              <Chip
                variant="caption"
                color={
                  pwa.installState === 'installed' || pwa.installState === 'installable'
                    ? 'lime'
                    : pwa.installState === 'insecure-origin'
                      ? 'rose'
                      : 'blue'
                }
              >
                {pwa.installStateLabel}
              </Chip>
            </div>

            <div className="rounded-2xl border border-separator-border bg-background-secondary-default p-3.5 text-caption-1-regular text-text-secondary space-y-1.5">
              <div>
                Platform detected: <strong className="text-text-primary">{pwa.platform}</strong>{' '}
                ({pwa.isMobile ? 'Touch Mobile Layout' : 'Desktop Layout'})
              </div>
              <div>
                Offline Service Worker:{' '}
                <strong className={pwa.swRegistered ? 'text-emerald-500' : 'text-amber-500'}>
                  {pwa.swRegistered ? 'Active (./sw.js)' : pwa.isSecureContext ? 'Registering...' : 'Needs HTTPS or localhost'}
                </strong>
              </div>
              <div>
                Install state: <strong className="text-text-primary">{pwa.installState}</strong>
                {pwa.swUpdateWaiting ? ' · update waiting to activate' : ''}
              </div>
              {!pwa.isSecureContext && (
                <p className="text-amber-500">
                  Mobile browsers only allow PWA install over <strong>HTTPS</strong> (like Netlify/cPanel SSL) or <code>localhost</code>, not plain HTTP IP addresses.
                </p>
              )}
              {pwa.platform === 'ios' && !pwa.isStandalone && (
                <p className="text-text-primary">
                  On iPhone/iPad Safari: tap the <strong>Share (⎋)</strong> button at the bottom bar, then choose <strong>Add to Home Screen</strong>.
                </p>
              )}
            </div>

            {!pwa.isStandalone && (
              <button
                type="button"
                onClick={() => void handleInstallPwa()}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-b from-accent-500 to-accent-600 px-4 py-2.5 text-body-2-semibold text-text-white shadow-nav-selected hover:brightness-[1.06]"
              >
                <Download className="size-4" />
                {pwa.installState === 'installable'
                  ? 'Install LocalMind App Now'
                  : pwa.installState === 'insecure-origin'
                    ? 'Install requires HTTPS or localhost'
                    : pwa.installState === 'guide-required'
                      ? 'Show iPhone / iPad install steps'
                      : 'Try native install / show browser steps'}
              </button>
            )}
            {pwa.isStandalone && (
              <p className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-caption-1-medium text-emerald-600">
                LocalMind is running as an installed app. Offline shell and updates are handled by the service worker.
              </p>
            )}
            {pwa.swUpdateWaiting && (
              <button
                type="button"
                onClick={() => {
                  void applyWaitingServiceWorkerUpdate().then((applied) => {
                    if (applied) window.location.reload();
                  });
                }}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-amber-500/40 bg-amber-500/12 px-4 py-2.5 text-body-2-semibold text-amber-600 hover:bg-amber-500/20"
              >
                <RefreshCw className="size-4" />
                Apply waiting app update
              </button>
            )}

            <div className="flex items-center justify-between border-t border-separator-border pt-3">
              <span className="text-body-2-medium text-text-primary">Appearance Theme</span>
              <ThemeToggle />
            </div>
          </section>

          {/* Urdu Voice Input, Built-in Translation & OCR */}
          <section className="rounded-2xl border border-border-button-default bg-background-primary-default p-4 shadow-card sm:rounded-3xl sm:p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Mic className="size-5 text-accent-500" />
                <h3 className="text-headline-semibold text-text-primary">
                  Voice, Urdu Translation &amp; OCR
                </h3>
              </div>
              <Chip variant="caption" color={isNativeSpeechSupported() ? 'lime' : 'yellow'}>
                {isNativeSpeechSupported() ? 'Native Mic Ready' : 'Keyboard Voice'}
              </Chip>
            </div>

            <label className="flex flex-col gap-1 text-caption-1-medium text-text-secondary">
              Voice Recognition Language (System / Mobile Speech)
              <select
                value={settings.voiceLang}
                onChange={(e) =>
                  updateSettings({ voiceLang: e.target.value as VoiceLanguageCode })
                }
                className="rounded-xl border border-border-button-default bg-background-secondary-default px-3 py-2 text-body-2-regular text-text-primary outline-none focus:ring-2 focus:ring-border-focus-ring"
              >
                {VOICE_LANGUAGES.map((v) => (
                  <option key={v.code} value={v.code}>
                    {v.label}
                  </option>
                ))}
              </select>
            </label>

            <div className="space-y-3 rounded-2xl border border-separator-border bg-background-secondary-default p-3.5">
              <Switch
                size="sm"
                isSelected={settings.autoTranslateVoiceToEnglish}
                onChange={(val) => updateSettings({ autoTranslateVoiceToEnglish: val })}
              >
                <span className="flex flex-col">
                  <span className="text-body-2-medium text-text-primary">
                    Auto-bridge Urdu / Arabic voice for AI &amp; Search
                  </span>
                  <span className="text-caption-2-regular text-text-secondary">
                    {isNativeTranslatorSupported()
                      ? 'Using Chrome built-in on-device Translator + bilingual prompt.'
                      : 'Pairs Urdu speech cleanly with English catalog & KB reasoning.'}
                  </span>
                </span>
              </Switch>

              <Switch
                size="sm"
                isSelected={settings.autoSpeakReplies}
                onChange={(val) => updateSettings({ autoSpeakReplies: val })}
              >
                <span className="text-body-2-medium text-text-primary">
                  Auto-speak AI replies aloud (System TTS)
                </span>
              </Switch>
            </div>

            <label className="flex flex-col gap-1 text-caption-1-medium text-text-secondary">
              <span className="inline-flex items-center gap-1.5">
                <Languages className="size-3.5 text-accent-500" />
                OCR Scan Language (Images &amp; Scanned PDFs)
              </span>
              <select
                value={settings.ocrLang}
                onChange={(e) =>
                  updateSettings({ ocrLang: e.target.value as OcrLanguagePreset })
                }
                className="rounded-xl border border-border-button-default bg-background-secondary-default px-3 py-2 text-body-2-regular text-text-primary outline-none focus:ring-2 focus:ring-border-focus-ring"
              >
                <option value="eng+urd">English + Urdu (Recommended Bilingual OCR)</option>
                <option value="eng+urd+ara">English + Urdu + Arabic (Multilingual OCR)</option>
                <option value="eng">English Only (Fastest OCR)</option>
                <option value="urd">Urdu Only (اردو دستاویزات)</option>
                <option value="ara">Arabic Only (العربية)</option>
              </select>
            </label>

            {/* Urdu & Multilingual TTS Voice Controls */}
            <div className="space-y-3 rounded-2xl border border-separator-border bg-background-secondary-default p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-caption-1-semibold text-text-primary">
                  Speak Aloud (TTS) &amp; Native Urdu Voice
                </span>
                <Chip variant="caption" color={hasUrduTtsVoice() ? 'lime' : 'yellow'}>
                  {hasUrduTtsVoice()
                    ? 'Native Urdu TTS Installed'
                    : `${speechVoices.length} OS Voice(s) · Fallback Ready`}
                </Chip>
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <label className="flex flex-col gap-1 text-caption-1-medium text-text-secondary">
                  Preferred Voice (Optional)
                  <select
                    value={settings.ttsVoiceUri}
                    onChange={(e) => updateSettings({ ttsVoiceUri: e.target.value })}
                    className="rounded-xl border border-border-button-default bg-background-primary-default px-2.5 py-2 text-body-2-regular text-text-primary outline-none"
                  >
                    <option value="">Auto-match ({settings.voiceLang})</option>
                    {speechVoices.map((v) => (
                      <option key={v.voiceURI} value={v.voiceURI}>
                        {v.name} ({v.lang})
                      </option>
                    ))}
                  </select>
                </label>

                <label className="flex flex-col gap-1 text-caption-1-medium text-text-secondary">
                  Speech Speed ({settings.ttsRate.toFixed(2)}x)
                  <input
                    type="range"
                    min="0.7"
                    max="1.4"
                    step="0.05"
                    value={settings.ttsRate}
                    onChange={(e) =>
                      updateSettings({ ttsRate: Number.parseFloat(e.target.value) })
                    }
                    className="mt-2 accent-accent-500"
                  />
                </label>
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() =>
                    speakText(
                      'السلام علیکم! لوکل مائنڈ اے آئی اسٹوڈیو اب اردو میں سننے اور بولنے کے لیے تیار ہے۔',
                      'ur-PK',
                      {
                        rate: settings.ttsRate,
                        voiceUri: settings.ttsVoiceUri || undefined,
                        onNotice: (m) => toast.info(m),
                      }
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl border border-border-button-default bg-background-primary-default px-3 py-1.5 text-caption-1-semibold text-text-primary hover:border-accent-500"
                >
                  Test Urdu Voice (اردو سنیں)
                </button>
                <button
                  type="button"
                  onClick={() =>
                    speakText('LocalMind AI Studio is ready for private local inference.', 'en-US', {
                      rate: settings.ttsRate,
                      voiceUri: settings.ttsVoiceUri || undefined,
                    })
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl border border-border-button-default bg-background-primary-default px-3 py-1.5 text-caption-1-medium text-text-secondary hover:text-text-primary"
                >
                  Test English
                </button>
                <button
                  type="button"
                  onClick={() => stopSpeaking()}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-border-button-default bg-background-primary-default px-2.5 py-1.5 text-caption-1-medium text-text-secondary hover:text-text-primary"
                >
                  Stop Audio
                </button>
              </div>
            </div>
          </section>

          {/* Owner Freedom: Branding, High-Contrast Accessibility, Font Size & Backup */}
          <section className="rounded-2xl border border-border-button-default bg-background-primary-default p-4 shadow-card sm:rounded-3xl sm:p-5 lg:col-span-2">
            <Accordion variant="divided" allowsMultipleExpanded defaultExpandedKeys={['branding']}>
              <AccordionItem
                id="branding"
                title="Owner Customization, Contrast & Low-Vision Accessibility"
                description="Full UI freedom: customize brand name, accent palette, high-contrast WCAG AAA mode, font size, taskbar visibility & config backup."
              >
                <div className="grid grid-cols-1 gap-4 pt-2 md:grid-cols-2">
                  <div className="space-y-3">
                    <label className="flex flex-col gap-1 text-caption-1-medium text-text-secondary">
                      Custom Workspace / Brand Name
                      <input
                        value={settings.brandName}
                        onChange={(e) => updateSettings({ brandName: e.target.value })}
                        placeholder="LocalMind AI"
                        className="rounded-xl border border-border-button-default bg-background-secondary-default px-3 py-2 text-body-2-regular text-text-primary outline-none focus:ring-2 focus:ring-border-focus-ring"
                      />
                    </label>

                    <div className="space-y-1.5">
                      <span className="block text-caption-1-medium text-text-secondary">
                        Brand Accent Theme Color
                      </span>
                      <div className="flex flex-wrap gap-2">
                        {(Object.keys(ACCENT_THEMES) as AccentThemeKey[]).map((key) => {
                          const item = ACCENT_THEMES[key];
                          const active = settings.accentTheme === key;
                          return (
                            <button
                              key={key}
                              type="button"
                              onClick={() => updateSettings({ accentTheme: key })}
                              className={
                                active
                                  ? 'inline-flex items-center gap-1.5 rounded-xl border-2 border-accent-500 bg-background-secondary-default px-2.5 py-1.5 text-caption-1-semibold text-text-primary'
                                  : 'inline-flex items-center gap-1.5 rounded-xl border border-border-button-default bg-background-secondary-default px-2.5 py-1.5 text-caption-1-medium text-text-secondary hover:text-text-primary'
                              }
                            >
                              <span
                                className="size-3 rounded-full"
                                style={{ backgroundColor: item.swatch }}
                              />
                              {item.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <label className="flex flex-col gap-1 text-caption-1-medium text-text-secondary">
                      Typography Scale (Low-Vision Readability)
                      <select
                        value={settings.fontScale}
                        onChange={(e) =>
                          updateSettings({ fontScale: e.target.value as FontScalePreset })
                        }
                        className="rounded-xl border border-border-button-default bg-background-secondary-default px-3 py-2 text-body-2-regular text-text-primary outline-none"
                      >
                        <option value="standard">Standard (15px default)</option>
                        <option value="comfortable">Comfortable Large (+13% text &amp; controls)</option>
                        <option value="large">Accessibility Extra Large (+26% low-vision friendly)</option>
                      </select>
                    </label>
                  </div>

                  <div className="space-y-3">
                    <div className="space-y-2.5 rounded-2xl border border-separator-border bg-background-secondary-default p-3.5">
                      <Switch
                        size="sm"
                        isSelected={settings.highContrast}
                        onChange={(val) => updateSettings({ highContrast: val })}
                      >
                        <span className="flex flex-col">
                          <span className="text-body-2-medium text-text-primary">
                            High-Contrast Mode (WCAG AAA)
                          </span>
                          <span className="text-caption-2-regular text-text-secondary">
                            Boosts text luminance, borders &amp; button edges in Light &amp; Dark mode.
                          </span>
                        </span>
                      </Switch>

                      <Switch
                        size="sm"
                        isSelected={settings.showResourceMonitor}
                        onChange={(val) => updateSettings({ showResourceMonitor: val })}
                      >
                        Show Live Device Resource Monitor Taskbar (SysMon)
                      </Switch>

                      <Switch
                        size="sm"
                        isSelected={settings.oneHandedRight}
                        onChange={(val) => updateSettings({ oneHandedRight: val })}
                      >
                        <span className="flex flex-col">
                          <span className="text-body-2-medium text-text-primary">
                            Right-Handed One-Handed Mobile Mode
                          </span>
                          <span className="text-caption-2-regular text-text-secondary">
                            Anchors Menu drawer, primary thumb controls &amp; swipe gestures for one-hand right-thumb reach.
                          </span>
                        </span>
                      </Switch>

                      <Switch
                        size="sm"
                        isSelected={settings.ctrlEnterToSend}
                        onChange={(val) => updateSettings({ ctrlEnterToSend: val })}
                      >
                        <span className="flex flex-col">
                          <span className="text-body-2-medium text-text-primary">
                            Ctrl+Enter to Send Message
                          </span>
                          <span className="text-caption-2-regular text-text-secondary">
                            OFF: Enter sends, Shift+Enter new line (default). ON: Ctrl/Cmd+Enter sends, Enter inserts a new line.
                          </span>
                        </span>
                      </Switch>
                    </div>

                    <label className="flex flex-col gap-1 text-caption-1-medium text-text-secondary">
                      Custom Default System Instructions (Optional)
                      <textarea
                        rows={2}
                        value={settings.customSystemPrompt}
                        onChange={(e) => updateSettings({ customSystemPrompt: e.target.value })}
                        placeholder="e.g., Always respond with concise bullet points and include Urdu summary..."
                        className="rounded-xl border border-border-button-default bg-background-secondary-default px-3 py-2 text-body-2-regular text-text-primary outline-none focus:ring-2 focus:ring-border-focus-ring"
                      />
                    </label>

                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          const blob = new Blob([exportSettingsJson()], {
                            type: 'application/json',
                          });
                          const url = URL.createObjectURL(blob);
                          const a = document.createElement('a');
                          a.href = url;
                          a.download = 'localmind-settings-backup.json';
                          a.click();
                          URL.revokeObjectURL(url);
                          toast.success('Exported configuration JSON');
                        }}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-border-button-default bg-background-secondary-default px-3 py-1.5 text-caption-1-semibold text-text-primary hover:border-accent-500"
                      >
                        <Download className="size-3.5" />
                        Export Config JSON
                      </button>

                      <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-border-button-default bg-background-secondary-default px-3 py-1.5 text-caption-1-semibold text-text-primary hover:border-accent-500">
                        Import Config JSON
                        <input
                          type="file"
                          accept=".json,application/json"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            e.target.value = '';
                            if (!f) return;
                            void f.text().then((txt) => {
                              if (importSettingsJson(txt)) {
                                toast.success('Imported configuration!');
                              } else {
                                toast.error('Invalid configuration JSON file.');
                              }
                            });
                          }}
                        />
                      </label>
                    </div>
                  </div>
                </div>
              </AccordionItem>
            </Accordion>
          </section>
        </div>
      )}

      {/* TAB 2: AI ENGINE SPEED & LOCAL OLLAMA / LLAMA-SERVER BRIDGE */}
      {tab === 'engine' && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {/* Browser Speed & Threading Tuning */}
          <section className="rounded-2xl border border-border-button-default bg-background-primary-default p-4 shadow-card sm:rounded-3xl sm:p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Gauge className="size-5 text-accent-500" />
                <h3 className="text-headline-semibold text-text-primary">
                  In-Browser Performance &amp; Memory
                </h3>
              </div>
              <Chip
                variant="caption"
                color={capabilities?.crossOriginIsolated ? 'lime' : 'yellow'}
              >
                {capabilities?.crossOriginIsolated
                  ? `Multi-Thread (${capabilities.recommendedCpuThreads}T)`
                  : 'Single-Thread WASM'}
              </Chip>
            </div>

            <div className="rounded-2xl border border-separator-border bg-background-secondary-default p-3.5 text-caption-1-regular text-text-secondary space-y-1">
              <div className="flex items-center gap-1.5 text-text-primary font-medium">
                <Cpu className="size-4 text-accent-500" />
                {capabilities?.webgpuAvailable
                  ? `WebGPU Ready (${capabilities.gpuDescription})`
                  : 'No WebGPU detected (using CPU WebAssembly)'}
              </div>
              <p>
                {capabilities?.crossOriginIsolated
                  ? `SharedArrayBuffer is enabled — CPU models run across ${capabilities.recommendedCpuThreads} parallel threads.`
                  : 'SharedArrayBuffer is inactive here. Enable COOP/COEP headers (configured in Vite & .htaccess) for 3–4x faster CPU generation.'}
              </p>
            </div>

            <label className="flex flex-col gap-1 text-caption-1-medium text-text-secondary">
              Response Length Preset (Smaller = Much Faster on CPU)
              <select
                value={settings.responseLength}
                onChange={(e) =>
                  updateSettings({
                    responseLength: e.target.value as ResponseLengthPreset,
                  })
                }
                className="rounded-xl border border-border-button-default bg-background-secondary-default px-3 py-2 text-body-2-regular text-text-primary outline-none focus:ring-2 focus:ring-border-focus-ring"
              >
                <option value="fast">Fast &amp; Concise (~140 tokens — best for CPU/Mobile)</option>
                <option value="balanced">Balanced (~256 tokens)</option>
                <option value="detailed">Detailed (~512 tokens — slowest on CPU)</option>
              </select>
            </label>

            <label className="flex flex-col gap-1 text-caption-1-medium text-text-secondary">
              Model Context Window
              <select
                value={settings.cpuContextSize}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  updateSettings({
                    cpuContextSize:
                      v === 16384 || v === 8192 || v === 4096 || v === 2048 ? v : 1024,
                  });
                }}
                className="rounded-xl border border-border-button-default bg-background-secondary-default px-3 py-2 text-body-2-regular text-text-primary outline-none focus:ring-2 focus:ring-border-focus-ring"
              >
                <option value={1024}>1024 tokens (Fastest prefill &amp; lower RAM)</option>
                <option value={2048}>2048 tokens (Default — short chats)</option>
                <option value={4096}>4096 tokens (Documents + history)</option>
                <option value={8192}>8192 tokens (Local server / RAG heavy)</option>
                <option value={16384}>16384 tokens (PC Ollama / LM Studio)</option>
              </select>
              <span className="text-caption-2-regular text-text-tertiary">
                Applies to local .gguf (WASM), Ollama/LM Studio (sent as context
                length), and the context budget meter. Larger windows use more
                RAM and slower prefill on weak devices.
              </span>
            </label>
          </section>

          {/* Optional High-Speed Native Companion (Ollama / llama.cpp) */}
          <section className="rounded-2xl border border-border-button-default bg-background-primary-default p-4 shadow-card sm:rounded-3xl sm:p-5 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Server className="size-5 text-accent-500" />
                <h3 className="text-headline-semibold text-text-primary">
                  Optional Native AI Engine (Ollama / LAN)
                </h3>
              </div>
              <Chip variant="caption" color={settings.localServer.enabled ? 'blue' : 'soft'}>
                {settings.localServer.enabled ? 'Enabled' : 'Browser Only'}
              </Chip>
            </div>

            <p className="text-caption-1-regular text-text-secondary">
              Connect local <strong>Ollama / LM Studio</strong> or any <strong>OpenAI-compatible Cloud API</strong> (OpenAI, Groq, OpenRouter, DeepSeek). Testing automatically enables &amp; switches Chat to your live endpoint.
            </p>

            {/* Quick Provider Presets */}
            <div className="flex flex-wrap gap-1.5" data-no-swipe="true">
              {[
                { label: 'Ollama Local', kind: 'ollama' as LocalServerKind, url: 'http://127.0.0.1:11434' },
                { label: 'LM Studio', kind: 'openai-compatible' as LocalServerKind, url: 'http://127.0.0.1:1234/v1' },
                { label: 'Groq Cloud', kind: 'openai-compatible' as LocalServerKind, url: 'https://api.groq.com/openai/v1' },
                { label: 'OpenRouter', kind: 'openai-compatible' as LocalServerKind, url: 'https://openrouter.ai/api/v1' },
                { label: 'OpenAI API', kind: 'openai-compatible' as LocalServerKind, url: 'https://api.openai.com/v1' },
              ].map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => updateLocalServer({ kind: preset.kind, baseUrl: preset.url })}
                  className="rounded-lg border border-border-button-default bg-background-secondary-default px-2.5 py-1 text-caption-2-semibold text-text-secondary hover:border-accent-500 hover:text-text-primary"
                >
                  {preset.label}
                </button>
              ))}
            </div>

            <Switch
              size="sm"
              isSelected={settings.localServer.enabled}
              onChange={(val) => updateLocalServer({ enabled: val })}
            >
              Enable Live Server / Cloud API in Chat Switcher
            </Switch>

            <Switch
              size="sm"
              isSelected={settings.localServer.includeThinking !== false}
              onChange={(val) => updateLocalServer({ includeThinking: val })}
            >
              Show live reasoning / thinking steps (for Qwen3 / DeepSeek-R1)
            </Switch>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="flex flex-col gap-1 text-caption-1-medium text-text-secondary">
                Server Protocol
                <select
                  value={settings.localServer.kind}
                  onChange={(e) =>
                    updateLocalServer({ kind: e.target.value as LocalServerKind })
                  }
                  className="rounded-xl border border-border-button-default bg-background-secondary-default px-3 py-2 text-body-2-regular text-text-primary outline-none"
                >
                  <option value="ollama">Ollama (/api/tags &amp; /api/chat)</option>
                  <option value="openai-compatible">OpenAI / LM Studio / Cloud (/v1/...)</option>
                </select>
              </label>

              <label className="flex flex-col gap-1 text-caption-1-medium text-text-secondary">
                Server Base URL
                <input
                  value={settings.localServer.baseUrl}
                  onChange={(e) => updateLocalServer({ baseUrl: e.target.value })}
                  placeholder="http://127.0.0.1:11434 or https://api.groq.com/openai/v1"
                  className="rounded-xl border border-border-button-default bg-background-secondary-default px-3 py-2 text-body-2-regular text-text-primary outline-none"
                />
              </label>

              <label className="flex flex-col gap-1 text-caption-1-medium text-text-secondary">
                Model ID
                {serverModels.length > 0 ? (
                  <select
                    value={settings.localServer.modelName}
                    onChange={(e) => {
                      updateLocalServer({ modelName: e.target.value, enabled: true });
                      window.dispatchEvent(new CustomEvent(ACTIVATE_LOCAL_SERVER_EVENT));
                    }}
                    className="rounded-xl border border-border-button-default bg-background-secondary-default px-3 py-2 text-body-2-regular text-text-primary outline-none"
                  >
                    {serverModels.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    value={settings.localServer.modelName}
                    onChange={(e) => updateLocalServer({ modelName: e.target.value })}
                    placeholder="qwen2.5:1.5b"
                    className="rounded-xl border border-border-button-default bg-background-secondary-default px-3 py-2 text-body-2-regular text-text-primary outline-none"
                  />
                )}
              </label>

              <label className="flex flex-col gap-1 text-caption-1-medium text-text-secondary">
                API Key (Optional for local)
                <input
                  type="password"
                  value={settings.localServer.apiKey}
                  onChange={(e) => updateLocalServer({ apiKey: e.target.value })}
                  placeholder="Bearer token / sk-..."
                  className="rounded-xl border border-border-button-default bg-background-secondary-default px-3 py-2 text-body-2-regular text-text-primary outline-none"
                />
              </label>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                disabled={testingServer || pingingServer}
                onClick={() => void handleTestServer()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-b from-accent-500 to-accent-600 px-3.5 py-2 text-caption-1-semibold text-text-white shadow-nav-selected disabled:opacity-50"
              >
                <Sparkles className="size-3.5" />
                {testingServer ? 'Testing...' : 'Test, Fetch Models & Activate'}
              </button>
              <button
                type="button"
                disabled={testingServer || pingingServer}
                onClick={() => void handleBenchmarkServer()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-border-button-default bg-background-secondary-default px-3 py-2 text-caption-1-semibold text-text-primary hover:bg-background-secondary-hover disabled:opacity-50"
              >
                <Gauge className="size-3.5 text-emerald-500" />
                {pingingServer ? 'Measuring...' : 'Speed Ping'}
              </button>
              {settings.localServer.enabled && (
                <button
                  type="button"
                  onClick={() => {
                    activateLiveServerInChat();
                    onOpenChat?.();
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-caption-1-semibold text-emerald-500 hover:bg-emerald-500/20"
                >
                  Open Live Chat Now
                </button>
              )}
              {serverProbeMsg && (
                <span className="w-full text-caption-1-regular text-text-secondary">{serverProbeMsg}</span>
              )}
            </div>
          </section>

          {/* Persistent Model Vault & Storage Persistence */}
          <section className="rounded-2xl border border-border-button-default bg-background-primary-default p-4 shadow-card sm:rounded-3xl sm:p-5 lg:col-span-2 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <HardDrive className="size-5 text-accent-500" />
                <div>
                  <h3 className="text-headline-semibold text-text-primary">
                    Storage Health &amp; Persistent Model Vault
                  </h3>
                  <p className="text-caption-1-regular text-text-secondary">
                    Detects previously downloaded WebGPU, CPU ONNX, Dolphin GGUF, and local-folder models across restarts.
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Chip
                  variant="caption"
                  color={vault?.storage.persisted ? 'lime' : vault?.storage.isLikelyIncognito ? 'yellow' : 'soft'}
                >
                  {vault?.storage.persisted
                    ? 'Persistent Storage'
                    : vault?.storage.isLikelyIncognito
                      ? 'Incognito / Temp'
                      : 'Standard Profile'}
                </Chip>
                <button
                  type="button"
                  disabled={scanningVault}
                  onClick={() => void refreshVault()}
                  className="inline-flex items-center gap-1 rounded-xl border border-border-button-default bg-background-secondary-default px-2.5 py-1 text-caption-1-semibold text-text-secondary hover:text-text-primary"
                >
                  <RefreshCw className={scanningVault ? 'size-3.5 animate-spin' : 'size-3.5'} />
                  Rescan
                </button>
              </div>
            </div>

            {vault?.storage.isLikelyIncognito && (
              <AlertBanner
                tone="warning"
                title="Incognito windows isolate and delete model caches when closed"
                description="By browser security design, Chrome/Edge Incognito blocks sharing cache files with a normal window. Open LocalMind in a normal tab OR link a local disk folder below to keep .gguf weights permanently on disk."
              />
            )}

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="rounded-2xl border border-separator-border bg-background-secondary-default p-4 space-y-3">
                <Meter
                  label="Browser Quota Used"
                  value={vault?.storage.usedPercent ?? 0}
                  maxValue={100}
                  tone={(vault?.storage.usedPercent ?? 0) > 85 ? 'warning' : 'accent'}
                  size="sm"
                  description={
                    vault
                      ? `${vault.storage.usageMB.toLocaleString()} MB used of ${vault.storage.quotaMB.toLocaleString()} MB (${vault.cachedWebLLMKeys.length} WebGPU, ${vault.cachedOnnxKeys.length} CPU, ${vault.cachedGgufUrls.length} GGUF, OPFS ${vault.opfsSupported ? `${vault.opfsEntries.length} items` : 'N/A'}, ${vault.partialCount} partial)`
                      : 'Scanning local browser caches...'
                  }
                />

                <div className="flex flex-wrap gap-1.5">
                  {vault?.cachedWebLLMKeys.map((k) => (
                    <Chip key={`wllm-${k}`} variant="caption" color="lime">
                      GPU: {k}
                    </Chip>
                  ))}
                  {vault?.cachedOnnxKeys.map((k) => (
                    <Chip key={`onnx-${k}`} variant="caption" color="cyan">
                      CPU: {k}
                    </Chip>
                  ))}
                  {vault?.cachedGgufUrls.map((u) => (
                    <Chip key={`gguf-${u}`} variant="caption" color="purple">
                      GGUF: {u.split('/').pop()}
                    </Chip>
                  ))}
                </div>

                <div className="space-y-1 border-t border-separator-border pt-2.5 text-caption-2-regular text-text-secondary">
                  <p className="text-caption-1-semibold text-text-primary">
                    Where downloaded files are stored (this origin: {typeof window !== 'undefined' ? window.location.origin : '—'})
                  </p>
                  <p>
                    • <strong className="text-text-primary">WebGPU models (MLC):</strong> browser Cache Storage +
                    IndexedDB <code>webllm/model-cache</code> for this origin (managed by WebLLM; survives reloads,
                    cleared with site data).
                  </p>
                  <p>
                    • <strong className="text-text-primary">CPU models (ONNX):</strong> Cache API (<code>transformers-cache</code>)
                    for this origin.
                  </p>
                  <p>
                    • <strong className="text-text-primary">Dolphin GGUF downloads:</strong> Cache Storage{' '}
                    <code>lowend-ai-gguf-v1</code>; in-progress 2 MB chunks live in IndexedDB (<code>downloadChunks</code>)
                    so paused downloads resume. Docs, chats and embeddings live in IndexedDB (<code>lowend-erp</code>).
                  </p>
                  <p>
                    • <strong className="text-text-primary">Settings &amp; drafts:</strong> localStorage for this
                    origin (small; includes your API key if set — never uploaded by LocalMind).
                  </p>
                  <p>
                    • <strong className="text-text-primary">Linked folder vault:</strong>{' '}
                    {vault?.linkedFolderName
                      ? `your “${vault.linkedFolderName}” folder on disk (real files you can inspect).`
                      : 'none linked — link one on the right to keep .gguf files as real files on your PC/phone.'}{' '}
                    Incognito windows never share this storage with normal windows.
                  </p>
                </div>
                {vault && vault.partialCount > 0 && (
                  <p className="text-caption-2-medium text-amber-500">
                    {vault.partialCount} incomplete download(s) are saved in IndexedDB and will resume automatically —
                    see Chat → Studio Controls → Paused Downloads.
                  </p>
                )}
              </div>

              <div className="rounded-2xl border border-separator-border bg-background-secondary-default p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-body-2-semibold text-text-primary">
                    <FolderOpen className="size-4 text-accent-500" />
                    Linked OS Folder Vault
                  </span>
                  <Chip variant="caption" color={vault?.linkedFolderName ? 'blue' : 'soft'}>
                    {vault?.linkedFolderName ?? 'Unlinked'}
                  </Chip>
                </div>
                <p className="text-caption-1-regular text-text-secondary">
                  Link a folder on your PC/Android so `.gguf` downloads mirror straight to disk and load instantly next time without re-downloading.
                </p>

                {vault?.folderFiles && vault.folderFiles.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {vault.folderFiles.map((f) => (
                      <Chip key={f.name} variant="caption" color="lime">
                        {f.name} ({(f.sizeBytes / (1024 * 1024)).toFixed(0)} MB)
                      </Chip>
                    ))}
                  </div>
                )}

                <div className="flex flex-wrap gap-2 pt-1">
                  {vault?.folderPermissionNeeded ? (
                    <button
                      type="button"
                      onClick={async () => {
                        const ok = await reconnectModelVaultFolder();
                        if (ok) {
                          toast.success('Model vault folder reconnected');
                          await refreshVault();
                        }
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-accent-500 px-3 py-1.5 text-caption-1-semibold text-white"
                    >
                      <FolderOpen className="size-3.5" />
                      Reconnect Folder
                    </button>
                  ) : isFolderVaultSupported() ? (
                    <button
                      type="button"
                      onClick={async () => {
                        const res = await linkModelVaultFolder();
                        if (res.ok) {
                          toast.success(`Linked "${res.name}" folder`);
                          await refreshVault();
                        } else if (res.error) {
                          toast.error(res.error);
                        }
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-b from-accent-500 to-accent-600 px-3 py-1.5 text-caption-1-semibold text-white shadow-nav-selected"
                    >
                      <FolderOpen className="size-3.5" />
                      {vault?.linkedFolderName ? 'Change Folder' : 'Link Local Folder'}
                    </button>
                  ) : (
                    <span className="text-caption-2-regular text-text-tertiary">
                      Folder linking unavailable in this browser (use Chrome/Edge desktop or Android).
                    </span>
                  )}

                  {vault?.linkedFolderName && (
                    <button
                      type="button"
                      onClick={async () => {
                        await disconnectModelVaultFolder();
                        toast.info('Model vault folder unlinked');
                        await refreshVault();
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-border-button-default bg-background-primary-default px-3 py-1.5 text-caption-1-medium text-text-secondary hover:text-text-primary"
                    >
                      <Unplug className="size-3.5" />
                      Unlink
                    </button>
                  )}
                </div>
              </div>
            </div>
          </section>
        </div>
      )}

      {/* TAB 3: STANDALONE + EMBEDDABLE ERP PLUGIN BRIDGE */}
      {tab === 'plugin' && (
        <section className="rounded-2xl border border-border-button-default bg-background-primary-default p-4 shadow-card sm:rounded-3xl sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Plug className="size-5 text-accent-500" />
              <div>
                <h3 className="text-headline-semibold text-text-primary">
                  Standalone Module &amp; Universal ERP Plugin SDK
                </h3>
                <p className="text-caption-1-regular text-text-secondary">
                  Runs 100% standalone out of the box OR mounts cleanly inside any ERP (PHP, Laravel, Odoo, React) via <code>?embed=1</code>.
                </p>
              </div>
            </div>
            <Chip variant="caption" color="lime">
              Standalone Ready
            </Chip>
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <div className="rounded-2xl border border-separator-border bg-background-secondary-default p-4 space-y-1.5">
              <strong className="text-body-2-semibold text-text-primary">
                1. Standalone Mode (Default)
              </strong>
              <p className="text-caption-1-regular text-text-secondary">
                Zero external ERP or API required. Products, threads, PDFs, OCR scans, and AI weights persist locally in browser IndexedDB + CacheStorage.
              </p>
            </div>
            <div className="rounded-2xl border border-separator-border bg-background-secondary-default p-4 space-y-1.5">
              <strong className="text-body-2-semibold text-text-primary">
                2. Host ERP <code>postMessage</code> Events
              </strong>
              <p className="text-caption-1-regular text-text-secondary">
                Host ERP frames can send <code>LOCALMIND_CONTEXT_PUSH</code>,{' '}
                <code>LOCALMIND_OPEN_TAB</code>, or <code>LOCALMIND_ASK</code> cleanly without tight coupling.
              </p>
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-caption-1-semibold text-text-primary">
                Copyable ERP Embed Widget Snippet
              </span>
              <button
                type="button"
                onClick={() => {
                  void navigator.clipboard.writeText(embedSnippet).then(() => {
                    setCopiedEmbed(true);
                    toast.success('Copied ERP embed snippet');
                    window.setTimeout(() => setCopiedEmbed(false), 1600);
                  });
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-border-button-default bg-background-secondary-default px-2.5 py-1 text-caption-1-semibold text-text-primary"
              >
                {copiedEmbed ? <Check className="size-3.5 text-emerald-500" /> : <Copy className="size-3.5" />}
                {copiedEmbed ? 'Copied' : 'Copy Snippet'}
              </button>
            </div>
            <pre className="overflow-x-auto rounded-2xl border border-separator-border bg-background-secondary-default p-3.5 font-mono text-caption-1-regular text-text-primary">
              {embedSnippet}
            </pre>
          </div>
        </section>
      )}

      {/* TAB 4: DEPLOYMENT WIZARD + HARDWARE LAB */}
      {tab === 'deploy' && (
        <div className="space-y-5">
          <SetupDeployPanel capabilities={capabilities} onSyncMariaDB={onSyncMariaDB} />
          <DeviceDiagnosticsPanel
            capabilities={capabilities}
            heapStats={heapStats}
            onRefresh={onRefreshDiagnostics}
          />
        </div>
      )}
    </div>
  );
}
