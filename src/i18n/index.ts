import {
  getLanguage,
  LANGUAGES,
  type LanguageCode,
  type TranslationKey
} from "./languages";
import {
  resolveTemplate,
  translateWith,
  type TextDirection,
  type TranslateParams,
  type TranslatorSource
} from "./translator";

export * from "./languages";
export {
  isolateBidi,
  isolateLeftToRightRuns,
  plural,
  stripBidiIsolates,
  type PluralForms,
  type TextDirection,
  type TranslateParams
} from "./translator";

export interface Translator {
  (key: TranslationKey, params?: TranslateParams): string;
  readonly language: LanguageCode;
  readonly locale: string;
  readonly dir: TextDirection;
  /** The raw template for a key (plural form chosen by `count`), for rich rendering. */
  template(key: TranslationKey, count?: number): string;
  formatNumber(value: number, options?: Intl.NumberFormatOptions): string;
  /** "a, b and c" joined the way the language joins lists. */
  formatList(items: readonly string[], type?: Intl.ListFormatType): string;
  formatDateTime(value: Date | number | string, options?: Intl.DateTimeFormatOptions): string;
  /** "3 minutes ago" style relative time from an elapsed duration in milliseconds. */
  formatTimeAgo(elapsedMs: number): string;
}

const translatorCache = new Map<LanguageCode, Translator>();

const RELATIVE_TIME_STEPS: ReadonlyArray<[Intl.RelativeTimeFormatUnit, number]> = [
  ["second", 60],
  ["minute", 60],
  ["hour", 24],
  ["day", 7],
  ["week", 4.345],
  ["month", 12],
  ["year", Number.POSITIVE_INFINITY]
];

function buildTranslator(language: LanguageCode): Translator {
  const definition = getLanguage(language);
  const source: TranslatorSource = {
    language,
    locale: definition.locale,
    dir: definition.dir,
    catalog: definition.catalog,
    fallbackCatalog: language === "en" ? undefined : LANGUAGES.en.catalog
  };
  const translate = ((key: TranslationKey, params?: TranslateParams) =>
    translateWith(source, key, params)) as Translator;

  return Object.assign(translate, {
    language,
    locale: definition.locale,
    dir: definition.dir,
    template: (key: TranslationKey, count?: number) =>
      resolveTemplate(source, key, count),
    formatNumber: (value: number, options?: Intl.NumberFormatOptions) =>
      new Intl.NumberFormat(definition.locale, options).format(value),
    formatList: (items: readonly string[], type: Intl.ListFormatType = "conjunction") =>
      new Intl.ListFormat(definition.locale, { style: "long", type }).format(items),
    formatDateTime: (
      value: Date | number | string,
      options?: Intl.DateTimeFormatOptions
    ) =>
      new Intl.DateTimeFormat(definition.locale, options).format(
        value instanceof Date ? value : new Date(value)
      ),
    formatTimeAgo: (elapsedMs: number) => {
      const formatter = new Intl.RelativeTimeFormat(definition.locale, {
        numeric: "auto"
      });
      let amount = Math.max(0, elapsedMs) / 1000;
      for (const [unit, unitsInNext] of RELATIVE_TIME_STEPS) {
        if (amount < unitsInNext) {
          return formatter.format(-Math.round(amount), unit);
        }
        amount /= unitsInNext;
      }
      return formatter.format(-Math.round(amount), "year");
    }
  });
}

export function createTranslator(language: LanguageCode): Translator {
  let translator = translatorCache.get(language);
  if (!translator) {
    translator = buildTranslator(language);
    translatorCache.set(language, translator);
  }
  return translator;
}
