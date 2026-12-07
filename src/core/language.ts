import {
  detectLanguage,
  getLanguage,
  resolveLanguage,
  type LanguageCode,
  type LanguagePreference
} from "../i18n";

/**
 * Locales the operating system reports, most specific first: the POSIX locale
 * variables, then the ICU default (the Windows and macOS user locale).
 */
export function systemLocales(env: NodeJS.ProcessEnv = process.env): string[] {
  const posixLocales = [env.LC_ALL, env.LC_MESSAGES, env.LANG, env.LANGUAGE?.split(":")[0]];
  let icuLocale: string | undefined;
  try {
    icuLocale = Intl.DateTimeFormat().resolvedOptions().locale;
  } catch {
    icuLocale = undefined;
  }
  return [...posixLocales, icuLocale].filter(
    (locale): locale is string =>
      typeof locale === "string" &&
      locale.trim().length > 0 &&
      !/^(c|posix)([._@]|$)/i.test(locale.trim())
  );
}

export function detectSystemLanguage(env?: NodeJS.ProcessEnv): LanguageCode {
  return detectLanguage(systemLocales(env));
}

/** The concrete language for a stored preference ("auto" follows the system locale). */
export function resolvePreferredLanguage(
  preference: LanguagePreference | undefined,
  env?: NodeJS.ProcessEnv
): LanguageCode {
  return resolveLanguage(preference, systemLocales(env));
}

/** "Hebrew (עברית)", or just "English" when the two names are the same. */
export function languageDisplayName(code: LanguageCode): string {
  const { englishName, nativeName } = getLanguage(code);
  return englishName === nativeName ? englishName : `${englishName} (${nativeName})`;
}

/**
 * The language rule every AI operation states in its instructions, rendered from the registry so
 * any language added there is supported without touching the operations.
 */
export function renderLanguageInstruction(code: LanguageCode): string {
  const name = languageDisplayName(code);
  return [
    `Write every explanation (names, titles, purposes, stories, reasons and answers) in ${name}.`,
    `Write natural, native-quality ${getLanguage(code).englishName}, the way a native senior engineer would write it, not a translation from English.`,
    "Keep code identifiers, file paths, API names and quoted code exactly as written, left to right, and keep the technical terms engineers normally say in English (such as PR, API, cache) in English. Apart from those terms, never mix languages within a sentence.",
    "JSON keys, ids and other structured values stay exactly as specified."
  ].join(" ");
}
