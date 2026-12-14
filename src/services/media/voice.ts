export type VoiceLanguageCode = 'ur-PK' | 'en-US' | 'en-GB' | 'ur-IN' | 'ar-SA';

export interface VoiceLanguageOption {
  code: VoiceLanguageCode;
  label: string;
  shortLabel: string;
  dir: 'rtl' | 'ltr';
}

export const VOICE_LANGUAGES: VoiceLanguageOption[] = [
  { code: 'ur-PK', label: 'Urdu (Pakistan) — اردو', shortLabel: 'UR', dir: 'rtl' },
  { code: 'en-US', label: 'English (US)', shortLabel: 'EN', dir: 'ltr' },
  { code: 'ur-IN', label: 'Urdu (India) — اردو', shortLabel: 'UR-IN', dir: 'rtl' },
  { code: 'en-GB', label: 'English (UK)', shortLabel: 'EN-UK', dir: 'ltr' },
  { code: 'ar-SA', label: 'Arabic (العربية)', shortLabel: 'AR', dir: 'rtl' },
];

interface SpeechRecognitionAlternativeLike {
  transcript: string;
  confidence: number;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  0: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionErrorEventLike {
  error: string;
}

interface SpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives: number;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionInstance;

interface WindowWithSpeech extends Window {
  SpeechRecognition?: SpeechRecognitionCtor;
  webkitSpeechRecognition?: SpeechRecognitionCtor;
}

interface TranslatorInstance {
  translate: (text: string) => Promise<string>;
}

interface TranslatorNamespace {
  availability?: (opts: { sourceLanguage: string; targetLanguage: string }) => Promise<string>;
  create: (opts: { sourceLanguage: string; targetLanguage: string }) => Promise<TranslatorInstance>;
}

export function isNativeSpeechSupported(): boolean {
  if (typeof window === 'undefined') return false;
  const w = window as WindowWithSpeech;
  return Boolean(w.SpeechRecognition || w.webkitSpeechRecognition);
}

export function isNativeTranslatorSupported(): boolean {
  if (typeof self === 'undefined') return false;
  const globalAny = self as typeof self & { Translator?: TranslatorNamespace };
  return Boolean(globalAny.Translator && typeof globalAny.Translator.create === 'function');
}

/**
 * Translates text using the browser's built-in Chrome Translator API when available.
 * Returns null if the browser doesn't have the on-device Translator pack installed,
 * allowing callers to fall back seamlessly to bilingual LLM translation prompting.
 */
export async function tryNativeBrowserTranslate(
  text: string,
  sourceLanguage: string,
  targetLanguage: string
): Promise<string | null> {
  const cleaned = text.trim();
  if (!cleaned) return cleaned;
  const srcShort = sourceLanguage.split('-')[0].toLowerCase();
  const tgtShort = targetLanguage.split('-')[0].toLowerCase();
  if (srcShort === tgtShort) return cleaned;

  const globalAny = self as typeof self & { Translator?: TranslatorNamespace };
  if (!globalAny.Translator) return null;

  try {
    const translator = await globalAny.Translator.create({
      sourceLanguage: srcShort,
      targetLanguage: tgtShort,
    });
    const out = await translator.translate(cleaned);
    return out?.trim() || null;
  } catch {
    return null;
  }
}

export interface VoiceSessionCallbacks {
  lang: VoiceLanguageCode;
  continuous?: boolean;
  onInterim?: (text: string) => void;
  onFinal: (text: string) => void;
  onError?: (message: string) => void;
  onEnd?: () => void;
}

export function startNativeVoiceRecognition(callbacks: VoiceSessionCallbacks): () => void {
  const w = window as WindowWithSpeech;
  const Ctor = w.SpeechRecognition || w.webkitSpeechRecognition;
  if (!Ctor) {
    callbacks.onError?.(
      'Native browser voice recognition is unavailable here. Use mobile keyboard voice dictation or Chrome/Edge.'
    );
    callbacks.onEnd?.();
    return () => {};
  }

  const recognition = new Ctor();
  recognition.lang = callbacks.lang;
  recognition.interimResults = true;
  recognition.continuous = Boolean(callbacks.continuous);
  recognition.maxAlternatives = 1;

  let stopped = false;

  recognition.onresult = (event) => {
    let finalChunk = '';
    let interimChunk = '';
    for (let i = event.resultIndex; i < event.results.length; i += 1) {
      const res = event.results[i];
      const text = res[0]?.transcript ?? '';
      if (res.isFinal) {
        finalChunk += text;
      } else {
        interimChunk += text;
      }
    }
    if (interimChunk.trim()) {
      callbacks.onInterim?.(interimChunk.trim());
    }
    if (finalChunk.trim()) {
      callbacks.onFinal(finalChunk.trim());
    }
  };

  recognition.onerror = (event) => {
    if (event.error === 'aborted') return;
    const msg =
      event.error === 'not-allowed'
        ? 'Microphone permission denied. Allow microphone access in browser settings.'
        : event.error === 'no-speech'
          ? 'No speech detected — tap the mic and speak clearly.'
          : event.error === 'network'
            ? 'System speech engine needs network connectivity on this device.'
            : `Voice input error: ${event.error}`;
    callbacks.onError?.(msg);
  };

  recognition.onend = () => {
    if (!stopped) {
      stopped = true;
      callbacks.onEnd?.();
    }
  };

  try {
    recognition.start();
  } catch (err) {
    callbacks.onError?.(err instanceof Error ? err.message : String(err));
    callbacks.onEnd?.();
    return () => {};
  }

  return () => {
    if (!stopped) {
      stopped = true;
      try {
        recognition.stop();
      } catch {
        recognition.abort();
      }
      callbacks.onEnd?.();
    }
  };
}

export function speakText(text: string, langHint?: VoiceLanguageCode): boolean {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return false;
  const cleaned = text.trim();
  if (!cleaned) return false;

  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(cleaned);
  // Auto-detect Urdu Arabic script characters vs Latin
  const hasArabicScript = /[\u0600-\u06FF]/.test(cleaned);
  utterance.lang = hasArabicScript ? langHint ?? 'ur-PK' : 'en-US';
  utterance.rate = 1.0;
  window.speechSynthesis.speak(utterance);
  return true;
}

export function stopSpeaking(): void {
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
}
