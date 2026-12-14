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

export function containsDevanagari(text: string): boolean {
  return /[\u0900-\u097F]/.test(text);
}

/**
 * Phonetic Devanagari-to-Pakistani-Urdu transliterator.
 * Used when Android/Chrome SpeechRecognition returns Devanagari Hindi glyphs
 * while the user is dictating in Pakistani Urdu (`ur-PK`).
 */
export function transliterateDevanagariToUrdu(input: string): string {
  if (!containsDevanagari(input)) return input;

  // Multi-character nukta & conjunct sequences first
  let s = input
    .replace(/क़/g, 'ق')
    .replace(/ख़/g, 'خ')
    .replace(/ग़/g, 'غ')
    .replace(/ज़/g, 'ز')
    .replace(/ड़/g, 'ڑ')
    .replace(/ढ़/g, 'ڑھ')
    .replace(/फ़/g, 'ف')
    .replace(/य़/g, 'ی')
    .replace(/क्ष/g, 'کش')
    .replace(/त्र/g, 'تر')
    .replace(/ज्ञ/g, 'گی');

  const indepVowels: Record<string, string> = {
    अ: 'ا',
    आ: 'آ',
    इ: 'اِ',
    ई: 'ای',
    उ: 'اُ',
    ऊ: 'او',
    ए: 'اے',
    ऐ: 'اے',
    ओ: 'او',
    औ: 'او',
    ऋ: 'ر',
  };

  const aspirated: Record<string, string> = {
    ख: 'کھ',
    घ: 'گھ',
    छ: 'چھ',
    झ: 'جھ',
    ठ: 'ٹھ',
    ढ: 'ڈھ',
    थ: 'تھ',
    ध: 'دھ',
    फ: 'پھ',
    भ: 'بھ',
  };

  const consonants: Record<string, string> = {
    क: 'ک',
    ग: 'گ',
    च: 'چ',
    ज: 'ج',
    ट: 'ٹ',
    ड: 'ڈ',
    ण: 'ن',
    त: 'ت',
    द: 'د',
    न: 'ن',
    प: 'پ',
    ब: 'ب',
    म: 'م',
    य: 'ی',
    र: 'ر',
    ल: 'ل',
    व: 'و',
    श: 'ش',
    ष: 'ش',
    स: 'س',
    ह: 'ہ',
    ङ: 'ن',
    ञ: 'ن',
    ळ: 'ل',
  };

  const matras: Record<string, string> = {
    'ा': 'ا',
    'ि': '',
    'ी': 'ی',
    'ु': '',
    'ू': 'و',
    'े': 'ے',
    'ै': 'ے',
    'ो': 'و',
    'ौ': 'و',
    'ं': 'ں',
    'ँ': 'ں',
    'ः': 'ہ',
    '्': '',
    'ृ': 'ر',
  };

  const digitsAndPunct: Record<string, string> = {
    '।': '۔',
    '॥': '۔',
    '?': '؟',
    ',': '،',
    '०': '۰',
    '१': '۱',
    '२': '۲',
    '३': '۳',
    '४': '۴',
    '५': '۵',
    '६': '۶',
    '७': '۷',
    '८': '۸',
    '९': '۹',
  };

  let out = '';
  const chars = Array.from(s);
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    if (digitsAndPunct[ch] !== undefined) {
      out += digitsAndPunct[ch];
    } else if (indepVowels[ch] !== undefined) {
      out += indepVowels[ch];
    } else if (aspirated[ch] !== undefined) {
      out += aspirated[ch];
    } else if (consonants[ch] !== undefined) {
      out += consonants[ch];
    } else if (matras[ch] !== undefined) {
      out += matras[ch];
    } else if (ch === '़') {
      // Standalone nukta already handled above
    } else {
      out += ch;
    }
  }

  return out
    .replace(/हैं(\s|$)/g, 'ہیں$1')
    .replace(/है(\s|$)/g, 'ہے$1')
    .replace(/में(\s|$)/g, 'میں$1')
    .replace(/नहीं(\s|$)/g, 'نہیں$1')
    .replace(/कया(\s|$)/g, 'کیا$1')
    .replace(/क्या(\s|$)/g, 'کیا$1');
}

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

export interface InstalledVoiceInfo {
  voiceURI: string;
  name: string;
  lang: string;
  localService: boolean;
}

export function stripMarkdownForSpeech(raw: string): string {
  return raw
    .replace(/<details>[\s\S]*?<\/details>/gi, ' ')
    .replace(/```[\s\S]*?```/g, ' code block omitted ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '$1')
    .replace(/[#>*_|~]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function getInstalledSpeechVoices(): InstalledVoiceInfo[] {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return [];
  return window.speechSynthesis.getVoices().map((v) => ({
    voiceURI: v.voiceURI,
    name: v.name,
    lang: v.lang,
    localService: v.localService,
  }));
}

export function hasUrduTtsVoice(): boolean {
  const voices = getInstalledSpeechVoices();
  return voices.some((v) => v.lang.toLowerCase().startsWith('ur'));
}

export interface SpeakOptions {
  rate?: number;
  voiceUri?: string;
  onNotice?: (message: string) => void;
}

export function findBestVoiceForLang(
  targetLang: string,
  preferredVoiceUri?: string
): {
  voice: SpeechSynthesisVoice | null;
  matchType: 'exact' | 'regional-fallback' | 'none';
} {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return { voice: null, matchType: 'none' };
  }
  const voices = window.speechSynthesis.getVoices();
  if (voices.length === 0) return { voice: null, matchType: 'none' };

  if (preferredVoiceUri) {
    const manual = voices.find((v) => v.voiceURI === preferredVoiceUri);
    if (manual) return { voice: manual, matchType: 'exact' };
  }

  const normalized = targetLang.toLowerCase();
  const baseLang = normalized.split('-')[0];

  const exact = voices.find((v) => v.lang.toLowerCase() === normalized);
  if (exact) return { voice: exact, matchType: 'exact' };

  const sameFamily = voices.find((v) => v.lang.toLowerCase().startsWith(`${baseLang}-`) || v.lang.toLowerCase() === baseLang);
  if (sameFamily) return { voice: sameFamily, matchType: 'exact' };

  // Phonetic fallback for Urdu/Arabic when OS lacks dedicated ur-PK TTS pack
  if (baseLang === 'ur') {
    const fallback = voices.find((v) => {
      const l = v.lang.toLowerCase();
      return l.startsWith('hi') || l.startsWith('ar') || l.startsWith('fa');
    });
    if (fallback) return { voice: fallback, matchType: 'regional-fallback' };
  }

  return { voice: null, matchType: 'none' };
}

export function speakText(
  text: string,
  langHint?: VoiceLanguageCode,
  options?: SpeakOptions
): boolean {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return false;
  const cleaned = stripMarkdownForSpeech(text);
  if (!cleaned) return false;

  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(cleaned);
  // Auto-detect Urdu/Arabic script vs Latin, or honor explicit Urdu/Arabic preference
  const hasArabicScript = /[\u0600-\u06FF]/.test(cleaned);
  const targetLang = hasArabicScript
    ? langHint && (langHint.startsWith('ur') || langHint.startsWith('ar'))
      ? langHint
      : 'ur-PK'
    : langHint ?? 'en-US';

  utterance.lang = targetLang;
  const matched = findBestVoiceForLang(targetLang, options?.voiceUri);
  if (matched.voice) {
    utterance.voice = matched.voice;
    utterance.lang = matched.voice.lang;
  } else if (hasArabicScript && targetLang.startsWith('ur')) {
    options?.onNotice?.(
      'No native Urdu TTS voice detected on this OS yet. Install Windows Urdu Speech / Android Google Speech Services for clearer Urdu pronunciation.'
    );
  }
  if (matched.matchType === 'regional-fallback' && matched.voice) {
    options?.onNotice?.(
      `Using regional fallback voice (${matched.voice.name} · ${matched.voice.lang}).`
    );
  }

  utterance.rate = Math.min(1.6, Math.max(0.65, options?.rate ?? 1.0));
  window.speechSynthesis.speak(utterance);
  return true;
}

export function stopSpeaking(): void {
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
}
