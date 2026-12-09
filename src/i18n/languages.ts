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
    sequence: {
      starts: ["then", "afterwards", "afterward", "after that", "finally", "lastly", "subsequently", "eventually"],
      openers: ["first", "firstly", "second", "secondly", "third", "thirdly", "next", "later"],
      commaOpeners: ["at the end", "in the end"],
      links: ["and then", "and finally", "and afterwards", "and afterward", "and after that", "and later"],
      pronouns: ["it", "they", "this", "these", "we", "you"],
      articles: ["the", "a", "an"],
      abbreviations: ["e.g.", "i.e.", "etc.", "vs."],
      conditions: ["if", "when", "whenever", "once", "unless", "while"]
    },
    catalog: en
  },
  he: {
    englishName: "Hebrew",
    nativeName: "עברית",
    locale: "he-IL",
    dir: "rtl",
    script: "Hebrew",
    aliases: ["iw"],
    sequence: {
      conjunction: "ו",
      starts: ["ראשית", "שנית", "שלישית", "קודם", "תחילה", "בהתחלה", "אז"],
      openers: ["בסוף"],
      commaOpeners: ["בהמשך"],
      links: ["ואז", "ובסוף", "לאחר מכן", "אחרי זה", "אחר כך", "לבסוף", "בשלב הבא"],
      pronouns: ["היא", "הוא", "הם", "הן", "זה", "זו"],
      articles: [],
      // A verb ("שומרת", "נשמרת"), not a definite noun ("הקובץ")…
      verbForm: "(?!ה)\\p{L}{2,}",
      // …nor a word that opens a scope ("בסוף כל בקשה", "בסוף יום העבודה", like "at the end of").
      scopeHeads: [
        "כל", "יום", "ימי", "שבוע", "חודש", "שנה", "שנת", "תהליך", "שלב", "סבב", "תור", "קריאה", "קריאת",
        "ריצה", "ריצת", "טעינה", "טעינת", "בנייה", "בניית", "הרצה", "הרצת", "עבודה", "עבודת", "פעולה", "פעולת"
      ],
      conditions: ["אם", "כאשר", "בעוד"],
      // "When" written onto the next word ("כשבקשה מגיעה", "ברגע שהמטמון ריק")…
      conditionPrefixes: ["כש", "ברגע ש", "בזמן ש"],
      // …but not words that only start like it ("כשלון", failure), nor their forms ("כשלונה").
      conditionLookalikes: ["כשל", "כשלים", "כשלון", "כשר", "כשרה", "כשרון", "כשיר", "כשירה"],
      conditionLookalikeStems: ["כשלונ", "כשרונ", "כשרות", "כשירות"]
    },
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
  /**
   * How a sentence is told as following another, so points with no proven sequence can be checked
   * against it. Only transitions between points count, never words inside a clause:
   * - `starts` open a sentence ("Then it saves");
   * - `openers` open it before a comma, colon or dash, or before one of `pronouns` or `articles` or, where
   *   the form of a word tells a verb, a word of `verbForm` ("First, …", "First it reads", "First the map
   *   is drawn", "בסוף שומרת") that is not one of `scopeHeads`, but not before a noun ("First screen",
   *   "first time", "Next to the cache", "בסוף יום העבודה");
   * - `commaOpeners` open it only before a comma ("At the end, …");
   * - `links` join it to the one before anywhere ("… and then …"), unless the sentence opens with one
   *   of `conditions` (or `conditionPrefixes`, written onto the next word, unless the word is one of
   *   `conditionLookalikes` or starts with one of `conditionLookalikeStems`): "If it misses, it reads the file and then rebuilds" tells what one case
   *   does, not an order between points;
   * - each sentence of a point is checked on its own; a period that ends one of `abbreviations` ends no sentence.
   * - `conjunction` is a prefix the language writes onto any of them ("ולבסוף").
   */
  readonly sequence: {
    readonly starts: readonly string[];
    readonly openers: readonly string[];
    readonly commaOpeners: readonly string[];
    readonly links: readonly string[];
    readonly pronouns: readonly string[];
    readonly articles: readonly string[];
    /** Regular-expression source for a word that is a verb, where its form tells (not English: "steps"). */
    readonly verbForm?: string;
    readonly scopeHeads?: readonly string[];
    readonly abbreviations?: readonly string[];
    readonly conditions: readonly string[];
    readonly conditionPrefixes?: readonly string[];
    readonly conditionLookalikes?: readonly string[];
    readonly conditionLookalikeStems?: readonly string[];
    readonly conjunction?: string;
  };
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