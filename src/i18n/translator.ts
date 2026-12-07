/**
 * Language-agnostic translation runtime shared by the UI and the server.
 *
 * Catalog leaves are either plain strings with `{name}` placeholders or plural
 * forms built with `plural()`, chosen by `Intl.PluralRules` from the `count`
 * parameter. In right-to-left languages every interpolated string value is
 * wrapped in Unicode first-strong isolates, so an English identifier or file
 * path inside a Hebrew sentence never reorders the words around it.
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

export function interpolate(
  template: string,
  params: TranslateParams | undefined,
  direction: TextDirection,
  locale: string
): string {
  if (!params) {
    return template;
  }
  return template.replace(PLACEHOLDER_PATTERN, (placeholder, name: string) => {
    const value = params[name];
    if (value === undefined) {
      return placeholder;
    }
    if (typeof value === "number") {
      return new Intl.NumberFormat(locale).format(value);
    }
    return direction === "rtl" ? isolateBidi(value) : value;
  });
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
