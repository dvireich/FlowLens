import {
  detectLanguage,
  type LanguageCode,
  type LanguagePreference
} from "../../i18n";
import { browserLocales, getActiveTranslator } from "./active";

export * from "../../i18n";
export {
  browserLocales,
  getActiveTranslator,
  readCachedLanguage,
  setActiveLanguage,
  translate,
  writeCachedLanguage
} from "./active";
export { I18nProvider, Trans, useI18n, useT } from "./react";

// Hebrew, Arabic, Syriac, Thaana, N'Ko and their presentation forms.
const RTL_SCRIPT_REGEX = /[\u0590-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFF]/;

export function containsRtlText(text?: string | null): boolean {
  return Boolean(text) && RTL_SCRIPT_REGEX.test(text as string);
}

/**
 * Direction for a piece of free text (AI prose, user questions): right-to-left
 * when it contains a right-to-left script, else left-to-right; empty text
 * follows the interface direction.
 */
export function resolveTextDir(
  text: string | null | undefined,
  interfaceDir: "ltr" | "rtl" = getActiveTranslator().dir
): "rtl" | "ltr" {
  if (text && containsRtlText(text)) {
    return "rtl";
  }
  if (text && text.trim().length > 0) {
    return "ltr";
  }
  return interfaceDir;
}

/** The language the UI should use: the stored choice, else the system locale. */
export function resolveUiLanguage(
  preference: LanguagePreference | undefined,
  systemLanguage?: LanguageCode
): LanguageCode {
  if (preference && preference !== "auto") {
    return preference;
  }
  return systemLanguage ?? detectLanguage(browserLocales());
}
