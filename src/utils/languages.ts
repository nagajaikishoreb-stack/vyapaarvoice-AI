import type { LanguageMode } from '../types/business';

export interface LanguageOption {
  code: string;
  short: string;
  englishName: string;
  nativeName: string;
  bcp47: string;
  rtl?: boolean;
}

export const SUPPORTED_LANGUAGES: LanguageOption[] = [
  { code: 'auto', short: 'Auto', englishName: 'Automatic Detection', nativeName: 'Auto Detect (Any Language)', bcp47: 'en-IN' },
  { code: 'te', short: 'తెలుగు', englishName: 'Telugu', nativeName: 'తెలుగు (Telugu)', bcp47: 'te-IN' },
  { code: 'en', short: 'EN', englishName: 'English', nativeName: 'English', bcp47: 'en-IN' },
  { code: 'hi', short: 'हिन्दी', englishName: 'Hindi', nativeName: 'हिन्दी (Hindi)', bcp47: 'hi-IN' },
  { code: 'ta', short: 'தமிழ்', englishName: 'Tamil', nativeName: 'தமிழ் (Tamil)', bcp47: 'ta-IN' },
  { code: 'kn', short: 'ಕನ್ನಡ', englishName: 'Kannada', nativeName: 'ಕನ್ನಡ (Kannada)', bcp47: 'kn-IN' },
  { code: 'ml', short: 'മലയാളം', englishName: 'Malayalam', nativeName: 'മലയാളം (Malayalam)', bcp47: 'ml-IN' },
  { code: 'bn', short: 'বাংলা', englishName: 'Bengali', nativeName: 'বাংলা (Bengali)', bcp47: 'bn-IN' },
  { code: 'mr', short: 'मराठी', englishName: 'Marathi', nativeName: 'मराठी (Marathi)', bcp47: 'mr-IN' },
  { code: 'gu', short: 'ગુજરાતી', englishName: 'Gujarati', nativeName: 'ગુજરાતી (Gujarati)', bcp47: 'gu-IN' },
  { code: 'pa', short: 'ਪੰਜਾਬੀ', englishName: 'Punjabi', nativeName: 'ਪੰਜਾਬੀ (Punjabi)', bcp47: 'pa-IN' },
  { code: 'ur', short: 'اردو', englishName: 'Urdu', nativeName: 'اردو (Urdu)', bcp47: 'ur-IN', rtl: true },
  { code: 'ar', short: 'العربية', englishName: 'Arabic', nativeName: 'العربية (Arabic)', bcp47: 'ar-SA', rtl: true },
  { code: 'zh', short: '中文', englishName: 'Chinese', nativeName: '中文 (Chinese)', bcp47: 'zh-CN' },
  { code: 'ja', short: '日本語', englishName: 'Japanese', nativeName: '日本語 (Japanese)', bcp47: 'ja-JP' },
  { code: 'ko', short: '한국어', englishName: 'Korean', nativeName: '한국어 (Korean)', bcp47: 'ko-KR' },
  { code: 'fr', short: 'FR', englishName: 'French', nativeName: 'Français (French)', bcp47: 'fr-FR' },
  { code: 'de', short: 'DE', englishName: 'German', nativeName: 'Deutsch (German)', bcp47: 'de-DE' },
  { code: 'es', short: 'ES', englishName: 'Spanish', nativeName: 'Español (Spanish)', bcp47: 'es-ES' },
  { code: 'pt', short: 'PT', englishName: 'Portuguese', nativeName: 'Português (Portuguese)', bcp47: 'pt-BR' },
  { code: 'mixed', short: 'Tenglish', englishName: 'Mixed (Telugu + English)', nativeName: 'Mixed (TE + EN)', bcp47: 'en-IN' },
];

const LANGUAGE_MAP = new Map<string, LanguageOption>(
  SUPPORTED_LANGUAGES.map((opt) => [opt.code.toLowerCase(), opt])
);

export function normalizeLanguageCode(raw: unknown, fallback: LanguageMode = 'auto'): LanguageMode {
  if (typeof raw !== 'string') return fallback;
  const trimmed = raw.trim();
  if (!trimmed) return fallback;

  const lower = trimmed.toLowerCase();
  if (LANGUAGE_MAP.has(lower)) {
    return LANGUAGE_MAP.get(lower)!.code;
  }

  // Handle BCP-47 tags like te-IN, hi-IN, en-US, zh-CN -> base or clean tag
  const base = lower.split(/[-_]/)[0];
  if (base && LANGUAGE_MAP.has(base)) {
    // Keep full BCP-47 if it is a specific non-mapped regional variant or return base if known
    return LANGUAGE_MAP.get(base)!.code;
  }

  // Match by English name (e.g., "Italian", "Russian", "Thai")
  const byName = SUPPORTED_LANGUAGES.find(
    (opt) => opt.englishName.toLowerCase() === lower
  );
  if (byName) return byName.code;

  // Allow any safe custom BCP-47/ISO code (e.g., "it-IT", "ru", "th", "vi", "id")
  const sanitized = trimmed.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 24);
  return sanitized || fallback;
}

export function getLanguageOption(lang: LanguageMode): LanguageOption {
  const normalized = normalizeLanguageCode(lang, 'auto');
  const found = LANGUAGE_MAP.get(normalized.toLowerCase());
  if (found) return found;
  return {
    code: normalized,
    short: normalized.toUpperCase().slice(0, 8),
    englishName: normalized,
    nativeName: normalized,
    bcp47: normalized.includes('-') ? normalized : `${normalized}`,
  };
}

export function getBcp47Tag(lang: LanguageMode, navigatorLang?: string): string {
  const normalized = normalizeLanguageCode(lang, 'auto');
  if (normalized === 'auto') {
    if (navigatorLang && /^[a-zA-Z]{2,3}(-[a-zA-Z0-9]{2,8})*$/.test(navigatorLang)) {
      return navigatorLang;
    }
    return 'en-IN';
  }
  const found = LANGUAGE_MAP.get(normalized.toLowerCase());
  if (found) return found.bcp47;
  if (/^[a-zA-Z]{2,3}(-[a-zA-Z0-9]{2,8})+$/.test(normalized)) {
    return normalized;
  }
  return normalized;
}

export function detectScriptLanguage(text: string): string | null {
  if (!text) return null;
  if (/[\u0C00-\u0C7F]/.test(text)) return 'te'; // Telugu
  if (/[\u0900-\u097F]/.test(text)) return 'hi'; // Devanagari (Hindi/Marathi)
  if (/[\u0B80-\u0BFF]/.test(text)) return 'ta'; // Tamil
  if (/[\u0C80-\u0CFF]/.test(text)) return 'kn'; // Kannada
  if (/[\u0D00-\u0D7F]/.test(text)) return 'ml'; // Malayalam
  if (/[\u0980-\u09FF]/.test(text)) return 'bn'; // Bengali
  if (/[\u0A80-\u0AFF]/.test(text)) return 'gu'; // Gujarati
  if (/[\u0A00-\u0A7F]/.test(text)) return 'pa'; // Gurmukhi (Punjabi)
  if (/[\u0600-\u06FF]/.test(text)) {
    // Urdu-specific Nastaliq/Arabic extended characters (ٹ ڈ ڑ ں ے ہ)
    if (/[\u0679\u0688\u0691\u06BA\u06D2\u06C1]/.test(text)) return 'ur';
    return 'ar';
  }
  if (/[\u3040-\u309F\u30A0-\u30FF]/.test(text)) return 'ja'; // Japanese Kana
  if (/[\uAC00-\uD7AF\u1100-\u11FF]/.test(text)) return 'ko'; // Korean Hangul
  if (/[\u4E00-\u9FFF]/.test(text)) return 'zh'; // Chinese Han
  return null;
}

export function isRtlLanguage(lang: LanguageMode): boolean {
  const opt = getLanguageOption(lang);
  return Boolean(opt.rtl);
}
