/**
 * Language-agnostic translation runtime shared by the UI and the server.
 *
 * Catalog leaves are either plain strings with `{name}` placeholders or plural
 * forms built with `plural()`, chosen by `Intl.PluralRules` from the `count`
 * parameter. In right-to-left languages every left-to-right run of a sentence
 * (an interpolated identifier or file path, or an English term such as "API")
 * sits in a Unicode first-strong isolate, so it never reorders the words around
 * it; a prefix letter and its hyphen ("ב-API") and surrounding parentheses stay
 * outside the isolate.
 */

export type TextDirection = "ltr" | "rtl";

export interface PluralForms {
  readonly kind: "plural";
  readonly zero?: string;
  readonly one?: string;
  readonly two?: string;
  readonly few?: string;
  readonly many?: string;
  readonly other: string;
}

export function plural(forms: Omit<PluralForms, "kind">): PluralForms {
  return { kind: "plural", ...forms };
}

export interface CatalogTree {
  readonly [key: string]: string | PluralForms | CatalogTree;
}

/** Dotted paths to every translatable leaf of a catalog shape. */
export type CatalogKey<T, Prefix extends string = ""> = {
  [K in keyof T & string]: T[K] extends string | PluralForms
    ? `${Prefix}${K}`
    : CatalogKey<T[K], `${Prefix}${K}.`>;
}[keyof T & string];

export type TranslateParams = Readonly<Record<string, string | number>>;

const FIRST_STRONG_ISOLATE = "\u2068";
const POP_DIRECTIONAL_ISOLATE = "\u2069";
const PLACEHOLDER_PATTERN = /\{(\w+)\}/g;

export function isPluralForms(value: unknown): value is PluralForms {
  return (
    typeof value === "object" &&
    value !== null &&
    (value as { kind?: unknown }).kind === "plural"
  );
}

export function lookupCatalogEntry(
  catalog: CatalogTree,
  key: string
): string | PluralForms | undefined {
  let node: string | PluralForms | CatalogTree | undefined = catalog;
  for (const segment of key.split(".")) {
    if (typeof node !== "object" || node === null || isPluralForms(node)) {
      return undefined;
    }
    node = (node as CatalogTree)[segment];
  }
  if (typeof node === "string" || isPluralForms(node)) {
    return node;
  }
  return undefined;
}

export function selectPluralForm(
  forms: PluralForms,
  count: number,
  locale: string
): string {
  if (count === 0 && forms.zero !== undefined) {
    return forms.zero;
  }
  const category = new Intl.PluralRules(locale).select(count);
  return forms[category] ?? forms.other;
}

export function isolateBidi(text: string): string {
  return `${FIRST_STRONG_ISOLATE}${text}${POP_DIRECTIONAL_ISOLATE}`;
}

export function stripBidiIsolates(text: string): string {
  return text.replace(/[\u2066-\u2069]/g, "");
}

const RIGHT_TO_LEFT_LETTER = /[\p{Script=Hebrew}\p{Script=Arabic}]/u;
/**
 * A run of left-to-right words: from a Latin letter to the last Latin letter or digit before the
 * next right-to-left letter, spanning the spaces and punctuation between its words ("MCP, CLI, HTTP",
 * "end-to-end", "Node.js") but not trailing punctuation or brackets.
 */
const LEFT_TO_RIGHT_RUN = /\p{Script=Latin}[\p{Script=Latin}\d]*(?:[\s.,:;\/\\_\-&+'#@*·]+[\p{Script=Latin}\d]+)*/gu;
const ISOLATED_SPAN = /(\u2068[^\u2069]*\u2069)/u;
const PREFIXED_PLACEHOLDER = /([\p{Script=Hebrew}\p{Script=Arabic}])-\{(\w+)\}/gu;

/** Puts every left-to-right run of a right-to-left sentence that is not isolated yet in an isolate. */
export function isolateLeftToRightRuns(text: string): string {
  if (!RIGHT_TO_LEFT_LETTER.test(text)) return text;
  return text
    .split(ISOLATED_SPAN)
    .map((part) => (part.startsWith(FIRST_STRONG_ISOLATE) ? part : part.replace(LEFT_TO_RIGHT_RUN, (run) => isolateBidi(run))))
    .join("");
}

export function interpolate(
  template: string,
  params: TranslateParams | undefined,
  direction: TextDirection,
  locale: string
): string {
  if (!params) {
    return direction === "rtl" ? isolateLeftToRightRuns(template) : template;
  }
  const text = template
    // A prefix letter takes a hyphen only before a word in another script ("ב-API", but "בשכבה").
    .replace(PREFIXED_PLACEHOLDER, (whole, prefix: string, name: string) => {
      const value = params[name];
      return typeof value === "string" && RIGHT_TO_LEFT_LETTER.test(value.trimStart().charAt(0)) ? `${prefix}{${name}}` : whole;
    })
    .replace(PLACEHOLDER_PATTERN, (placeholder, name: string) => {
    const value = params[name];
    if (value === undefined) {
      return placeholder;
    }
    if (typeof value === "number") {
      return new Intl.NumberFormat(locale).format(value);
    }
    // A value in the sentence's own script reads in place; its English runs are isolated below.
    if (direction !== "rtl" || RIGHT_TO_LEFT_LETTER.test(value)) return value;
    return value.includes(FIRST_STRONG_ISOLATE) ? value : isolateBidi(value);
  });
  return direction === "rtl" ? isolateLeftToRightRuns(text) : text;
}

export interface TranslatorSource {
  readonly language: string;
  readonly locale: string;
  readonly dir: TextDirection;
  readonly catalog: CatalogTree;
  /** Consulted when a key is missing from `catalog` (normally English). */
  readonly fallbackCatalog?: CatalogTree;
}

/** Resolves a key to its template (plural form already chosen), without interpolation. */
export function resolveTemplate(
  source: TranslatorSource,
  key: string,
  count?: number
): string {
  const entry =
    lookupCatalogEntry(source.catalog, key) ??
    (source.fallbackCatalog
      ? lookupCatalogEntry(source.fallbackCatalog, key)
      : undefined);
  if (entry === undefined) {
    return key;
  }
  if (typeof entry === "string") {
    return entry;
  }
  return selectPluralForm(entry, count ?? 0, source.locale);
}

export function translateWith(
  source: TranslatorSource,
  key: string,
  params?: TranslateParams
): string {
  const count = typeof params?.count === "number" ? params.count : undefined;
  const template = resolveTemplate(source, key, count);
  return interpolate(template, params, source.dir, source.locale);
}
