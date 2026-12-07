import { en } from "./locales/en";
import { he } from "./locales/he";
import type { CatalogKey, TextDirection } from "./translator";
import type { LanguageCode, LanguagePreference } from "./types";

export type { LanguageCode, LanguagePreference } from "./types";

/**
 * Every language MoleCode speaks. Adding a language is its code in `LanguageCode` (./types), one
 * entry here and its strings file under `./locales` (typed against the English catalog, so a
 * missing string is a compile error, as is a code without an entry or an entry without a code).
 */
export const LANGUAGES = {
  en: {
    englishName: "English",
    nativeName: "English",
    locale: "en-US",
    dir: "ltr",
    script: "Latin",
    aliases: [],
    catalog: en
  },
  he: {
    englishName: "Hebrew",
    nativeName: "עברית",
    locale: "he-IL",
    dir: "rtl",
    script: "Hebrew",
    aliases: ["iw"],
    catalog: he
  }
} as const satisfies Record<LanguageCode, LanguageDefinition>;

export interface LanguageDefinition {
  /** Name of the language in English, used in AI instructions. */
  readonly englishName: string;
  /** Name of the language in itself, shown in the language picker. */
  readonly nativeName: string;
  /** BCP 47 locale used for plural rules and number and date formatting. */
  readonly locale: string;
  readonly dir: TextDirection;
  /** Unicode script its prose is written in (a \p{Script=…} name), to tell its text from other languages'. */
  readonly script: string;
  /** Legacy or alternative ISO 639 codes that also select this language. */
  readonly aliases: readonly string[];
  readonly catalog: Catalog;
}

export type Catalog = typeof en;
export type TranslationKey = CatalogKey<Catalog>;

export const DEFAULT_LANGUAGE: LanguageCode = "en";

export const LANGUAGE_CODES = Object.keys(LANGUAGES) as LanguageCode[];

export function isLanguageCode(value: unknown): value is LanguageCode {
  return typeof value === "string" && Object.hasOwn(LANGUAGES, value);
}

export function isLanguagePreference(value: unknown): value is LanguagePreference {
  return value === "auto" || isLanguageCode(value);
}

export function getLanguage(code: LanguageCode): LanguageDefinition {
  return LANGUAGES[code];
}

/** Maps a locale tag such as "he-IL", "iw_IL.UTF-8" or "en" to a supported language. */
export function matchLanguage(locale: string | undefined | null): LanguageCode | undefined {
  if (!locale) {
    return undefined;
  }
  const primarySubtag = locale.trim().toLowerCase().split(/[-_.@]/)[0];
  return LANGUAGE_CODES.find(
    (code) =>
      code === primarySubtag ||
      (LANGUAGES[code].aliases as readonly string[]).includes(primarySubtag)
  );
}

/** The first supported language among the given locales, else English. */
export function detectLanguage(
  locales: Iterable<string | undefined | null>
): LanguageCode {
  for (const locale of locales) {
    const match = matchLanguage(locale);
    if (match) {
      return match;
    }
  }
  return DEFAULT_LANGUAGE;
}

export function resolveLanguage(
  preference: LanguagePreference | undefined,
  systemLocales: Iterable<string | undefined | null>
): LanguageCode {
  if (preference && preference !== "auto") {
    return preference;
  }
  return detectLanguage(systemLocales);
}

const WORD_PATTERN = /\p{L}+/gu;
const scriptPatterns = new Map<string, RegExp>();

/**
 * Whether a text is prose in the given language's script: most of its words are written in it.
 * Terms engineers keep in another script ("ה-API", "cache") do not change what a sentence is
 * written in; a sentence with no words is not prose in any language.
 */
export function isWrittenIn(text: string, code: LanguageCode): boolean {
  const script = LANGUAGES[code].script;
  let pattern = scriptPatterns.get(script);
  if (!pattern) {
    pattern = new RegExp(`^\\p{Script=${script}}`, "u");
    scriptPatterns.set(script, pattern);
  }
  const words = text.match(WORD_PATTERN) ?? [];
  if (words.length === 0) return false;
  const inScript = words.filter((word) => pattern.test(word)).length;
  return inScript * 2 >= words.length;
}