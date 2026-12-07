import {
  createTranslator,
  DEFAULT_LANGUAGE,
  detectLanguage,
  type LanguageCode,
  type TranslateParams,
  type TranslationKey,
  type Translator
} from "../../i18n";

let activeTranslator: Translator = createTranslator(DEFAULT_LANGUAGE);

/** Called by the provider; non-React modules then translate in the active language. */
export function setActiveLanguage(language: LanguageCode): Translator {
  activeTranslator = createTranslator(language);
  return activeTranslator;
}

export function getActiveTranslator(): Translator {
  return activeTranslator;
}

/** Translate in the active UI language, for code outside React components. */
export function translate(key: TranslationKey, params?: TranslateParams): string {
  return activeTranslator(key, params);
}

const LANGUAGE_CACHE_KEY = "molecode.language";

export function browserLocales(): string[] {
  if (typeof navigator === "undefined") {
    return [];
  }
  return [...(navigator.languages ?? []), navigator.language].filter(Boolean);
}

/** Last language the UI rendered in, so a reload paints in it before settings arrive. */
export function readCachedLanguage(): LanguageCode {
  let cached: string | null = null;
  try {
    cached = typeof localStorage === "undefined" ? null : localStorage.getItem(LANGUAGE_CACHE_KEY);
  } catch {
    cached = null;
  }
  return detectLanguage(cached ? [cached] : browserLocales());
}

export function writeCachedLanguage(language: LanguageCode): void {
  try {
    localStorage.setItem(LANGUAGE_CACHE_KEY, language);
  } catch {
    // Storage can be unavailable (private mode); the next load re-detects.
  }
}
