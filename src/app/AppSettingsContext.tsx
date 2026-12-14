import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import type { LocalServerSettings } from '@/services/ai/localServerClient';
import type { ResponseLengthPreset } from '@/services/ai/models';
import type { OcrLanguagePreset } from '@/services/media/documentParser';
import type { VoiceLanguageCode } from '@/services/media/voice';

export interface AppSettings {
  voiceLang: VoiceLanguageCode;
  autoTranslateVoiceToEnglish: boolean;
  autoSpeakReplies: boolean;
  ocrLang: OcrLanguagePreset;
  responseLength: ResponseLengthPreset;
  cpuContextSize: 1024 | 2048;
  localServer: LocalServerSettings;
}

const SETTINGS_STORAGE_KEY = 'localmind_app_settings_v1';

function getDefaultSettings(): AppSettings {
  const browserLang =
    typeof navigator !== 'undefined' && navigator.language?.toLowerCase().startsWith('ur')
      ? 'ur-PK'
      : 'en-US';
  return {
    voiceLang: browserLang,
    autoTranslateVoiceToEnglish: true,
    autoSpeakReplies: false,
    ocrLang: 'eng+urd',
    responseLength: 'balanced',
    cpuContextSize: 1024,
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
    return {
      ...defaults,
      ...parsed,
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

  return (
    <AppSettingsContext.Provider
      value={{ settings, updateSettings, updateLocalServer, resetSettings }}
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
