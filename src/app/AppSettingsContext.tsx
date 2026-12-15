import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import type { LocalServerSettings } from '@/services/ai/localServerClient';
import type { ResponseLengthPreset } from '@/services/ai/models';
import type { OcrLanguagePreset } from '@/services/media/documentParser';
import type { VoiceLanguageCode } from '@/services/media/voice';

export type AccentThemeKey = 'blue' | 'indigo' | 'emerald' | 'violet' | 'amber' | 'rose';
export type FontScalePreset = 'standard' | 'comfortable' | 'large';

export const ACCENT_THEMES: Record<
  AccentThemeKey,
  {
    label: string;
    swatch: string;
    shades: Record<'50' | '100' | '200' | '300' | '400' | '500' | '600' | '700' | '800' | '900' | '950', string>;
  }
> = {
  blue: {
    label: 'Cobalt Blue',
    swatch: '#2563eb',
    shades: {
      50: 'oklch(0.97 0.014 254.6)',
      100: 'oklch(0.932 0.032 255.6)',
      200: 'oklch(0.882 0.059 254.1)',
      300: 'oklch(0.809 0.105 251.8)',
      400: 'oklch(0.707 0.165 254.6)',
      500: 'oklch(0.623 0.214 259.8)',
      600: 'oklch(0.546 0.245 262.9)',
      700: 'oklch(0.488 0.243 264.4)',
      800: 'oklch(0.424 0.199 265.6)',
      900: 'oklch(0.379 0.146 265.5)',
      950: 'oklch(0.282 0.091 267.9)',
    },
  },
  indigo: {
    label: 'Royal Indigo',
    swatch: '#4f46e5',
    shades: {
      50: 'oklch(0.962 0.018 272.3)',
      100: 'oklch(0.93 0.034 272.8)',
      200: 'oklch(0.87 0.065 274.0)',
      300: 'oklch(0.785 0.115 274.7)',
      400: 'oklch(0.673 0.182 276.9)',
      500: 'oklch(0.585 0.233 277.1)',
      600: 'oklch(0.511 0.262 276.9)',
      700: 'oklch(0.457 0.24 277.0)',
      800: 'oklch(0.398 0.195 277.3)',
      900: 'oklch(0.359 0.144 278.7)',
      950: 'oklch(0.257 0.09 281.3)',
    },
  },
  emerald: {
    label: 'Enterprise Emerald',
    swatch: '#059669',
    shades: {
      50: 'oklch(0.979 0.021 166.1)',
      100: 'oklch(0.95 0.052 163.0)',
      200: 'oklch(0.905 0.093 164.1)',
      300: 'oklch(0.845 0.143 164.9)',
      400: 'oklch(0.765 0.177 163.2)',
      500: 'oklch(0.696 0.17 162.5)',
      600: 'oklch(0.596 0.145 163.2)',
      700: 'oklch(0.508 0.118 165.6)',
      800: 'oklch(0.432 0.095 166.9)',
      900: 'oklch(0.378 0.077 168.9)',
      950: 'oklch(0.262 0.051 172.5)',
    },
  },
  violet: {
    label: 'Studio Violet',
    swatch: '#7c3aed',
    shades: {
      50: 'oklch(0.969 0.016 293.8)',
      100: 'oklch(0.943 0.029 294.6)',
      200: 'oklch(0.894 0.057 293.3)',
      300: 'oklch(0.811 0.111 293.6)',
      400: 'oklch(0.702 0.183 293.5)',
      500: 'oklch(0.606 0.25 292.7)',
      600: 'oklch(0.541 0.281 293.0)',
      700: 'oklch(0.491 0.27 292.6)',
      800: 'oklch(0.432 0.232 292.8)',
      900: 'oklch(0.38 0.189 293.7)',
      950: 'oklch(0.283 0.141 291.1)',
    },
  },
  amber: {
    label: 'Warm Amber',
    swatch: '#d97706',
    shades: {
      50: 'oklch(0.987 0.022 95.3)',
      100: 'oklch(0.962 0.059 95.6)',
      200: 'oklch(0.924 0.12 95.7)',
      300: 'oklch(0.879 0.169 91.6)',
      400: 'oklch(0.828 0.189 84.4)',
      500: 'oklch(0.769 0.188 70.1)',
      600: 'oklch(0.666 0.179 58.3)',
      700: 'oklch(0.555 0.163 49.0)',
      800: 'oklch(0.473 0.137 46.2)',
      900: 'oklch(0.414 0.112 45.9)',
      950: 'oklch(0.279 0.077 45.6)',
    },
  },
  rose: {
    label: 'Crimson Rose',
    swatch: '#e11d48',
    shades: {
      50: 'oklch(0.969 0.015 12.4)',
      100: 'oklch(0.941 0.03 12.6)',
      200: 'oklch(0.892 0.058 10.0)',
      300: 'oklch(0.81 0.117 11.6)',
      400: 'oklch(0.712 0.194 13.4)',
      500: 'oklch(0.645 0.246 16.4)',
      600: 'oklch(0.586 0.253 17.6)',
      700: 'oklch(0.514 0.222 16.9)',
      800: 'oklch(0.455 0.188 13.7)',
      900: 'oklch(0.41 0.159 10.3)',
      950: 'oklch(0.271 0.105 12.1)',
    },
  },
};

export interface AppSettings {
  brandName: string;
  voiceLang: VoiceLanguageCode;
  autoTranslateVoiceToEnglish: boolean;
  autoSpeakReplies: boolean;
  ttsRate: number;
  ttsVoiceUri: string;
  ocrLang: OcrLanguagePreset;
  responseLength: ResponseLengthPreset;
  cpuContextSize: 1024 | 2048 | 4096 | 8192 | 16384;
  highContrast: boolean;
  fontScale: FontScalePreset;
  accentTheme: AccentThemeKey;
  showResourceMonitor: boolean;
  oneHandedRight: boolean;
  menuSideNormalizedV1?: boolean;
  /** When true, plain Enter inserts a newline and Ctrl/Cmd+Enter sends. */
  ctrlEnterToSend: boolean;
  customSystemPrompt: string;
  localServer: LocalServerSettings;
}

const SETTINGS_STORAGE_KEY = 'localmind_app_settings_v1';

function getDefaultSettings(): AppSettings {
  const browserLang =
    typeof navigator !== 'undefined' && navigator.language?.toLowerCase().startsWith('ur')
      ? 'ur-PK'
      : 'en-US';
  return {
    brandName: 'LocalMind AI',
    voiceLang: browserLang,
    autoTranslateVoiceToEnglish: true,
    autoSpeakReplies: false,
    ttsRate: 1.0,
    ttsVoiceUri: '',
    ocrLang: 'eng+urd',
    responseLength: 'balanced',
    cpuContextSize: 1024,
    highContrast: false,
    fontScale: 'standard',
    accentTheme: 'blue',
    showResourceMonitor: true,
    oneHandedRight: false,
    menuSideNormalizedV1: true,
    ctrlEnterToSend: false,
    customSystemPrompt: '',
    localServer: {
      enabled: false,
      kind: 'ollama',
      baseUrl: 'http://127.0.0.1:11434',
      modelName: 'qwen2.5:1.5b',
      apiKey: '',
      availableModels: [],
      includeThinking: true,
    },
  };
}

function loadSettings(): AppSettings {
  const defaults = getDefaultSettings();
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<AppSettings>;
    const normalizedMenuSide = parsed.menuSideNormalizedV1 ? Boolean(parsed.oneHandedRight) : false;
    return {
      ...defaults,
      ...parsed,
      oneHandedRight: normalizedMenuSide,
      menuSideNormalizedV1: true,
      localServer: {
        ...defaults.localServer,
        ...(parsed.localServer ?? {}),
      },
    };
  } catch {
    return defaults;
  }
}

interface AppSettingsContextValue {
  settings: AppSettings;
  updateSettings: (patch: Partial<AppSettings>) => void;
  updateLocalServer: (patch: Partial<LocalServerSettings>) => void;
  resetSettings: () => void;
  exportSettingsJson: () => string;
  importSettingsJson: (raw: string) => boolean;
}

const AppSettingsContext = createContext<AppSettingsContextValue | null>(null);

export function AppSettingsProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<AppSettings>(loadSettings);

  useEffect(() => {
    try {
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
    } catch {
      // Ignore storage quota errors
    }
    const root = document.documentElement;
    root.classList.toggle('high-contrast', Boolean(settings.highContrast));
    root.dataset.fontScale = settings.fontScale;
    if (settings.brandName.trim()) {
      document.title = `${settings.brandName.trim()} — Private AI Studio`;
    }
    const palette = ACCENT_THEMES[settings.accentTheme] ?? ACCENT_THEMES.blue;
    for (const [shade, val] of Object.entries(palette.shades)) {
      root.style.setProperty(`--color-accent-${shade}`, val);
    }
  }, [settings]);

  const updateSettings = useCallback((patch: Partial<AppSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  }, []);

  const updateLocalServer = useCallback((patch: Partial<LocalServerSettings>) => {
    setSettings((prev) => ({
      ...prev,
      localServer: { ...prev.localServer, ...patch },
    }));
  }, []);

  const resetSettings = useCallback(() => {
    setSettings(getDefaultSettings());
  }, []);

  const exportSettingsJson = useCallback(() => {
    return JSON.stringify(settings, null, 2);
  }, [settings]);

  const importSettingsJson = useCallback((raw: string): boolean => {
    try {
      const parsed = JSON.parse(raw) as Partial<AppSettings>;
      if (!parsed || typeof parsed !== 'object') return false;
      const defaults = getDefaultSettings();
      setSettings({
        ...defaults,
        ...parsed,
        localServer: {
          ...defaults.localServer,
          ...(parsed.localServer ?? {}),
        },
      });
      return true;
    } catch {
      return false;
    }
  }, []);

  return (
    <AppSettingsContext.Provider
      value={{
        settings,
        updateSettings,
        updateLocalServer,
        resetSettings,
        exportSettingsJson,
        importSettingsJson,
      }}
    >
      {children}
    </AppSettingsContext.Provider>
  );
}

export function useAppSettings(): AppSettingsContextValue {
  const ctx = useContext(AppSettingsContext);
  if (!ctx) {
    throw new Error('useAppSettings must be used inside AppSettingsProvider');
  }
  return ctx;
}
