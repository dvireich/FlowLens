import {
  detectLanguage,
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
