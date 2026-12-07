import {
  createContext,
  useCallback,
  useContext,
  useLayoutEffect,
  useMemo,
  useState,
  type ReactNode
} from "react";
import type {
  LanguageCode,
  TextDirection,
  TranslationKey,
  Translator
} from "../../i18n";
import {
  getActiveTranslator,
  setActiveLanguage,
  writeCachedLanguage
} from "./active";

export interface I18nContextValue {
  t: Translator;
  language: LanguageCode;
  dir: TextDirection;
  setLanguage: (language: LanguageCode) => void;
}

const I18nContext = createContext<I18nContextValue | null>(null);

interface I18nProviderProps {
  initialLanguage: LanguageCode;
  children: ReactNode;
}

export function I18nProvider({ initialLanguage, children }: I18nProviderProps) {
  const [language, setLanguageState] = useState<LanguageCode>(initialLanguage);
  // Set synchronously so non-React helpers called during this render already
  // speak the new language.
  const t = setActiveLanguage(language);

  useLayoutEffect(() => {
    const root = document.documentElement;
    root.lang = t.locale;
    root.dir = t.dir;
    writeCachedLanguage(language);
  }, [language, t]);

  const setLanguage = useCallback((next: LanguageCode) => {
    setLanguageState(next);
  }, []);

  const value = useMemo<I18nContextValue>(
    () => ({ t, language, dir: t.dir, setLanguage }),
    [t, language, setLanguage]
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nContextValue {
  const value = useContext(I18nContext);
  if (value) {
    return value;
  }
  const t = getActiveTranslator();
  return { t, language: t.language, dir: t.dir, setLanguage: setActiveLanguage };
}

/** The translator for the current UI language; components re-render when it changes. */
export function useT(): Translator {
  return useI18n().t;
}

const PLACEHOLDER_PATTERN = /\{(\w+)\}/g;

interface TransProps {
  k: TranslationKey;
  /** Values for `{name}` placeholders; strings and elements are bidi-isolated. */
  values?: Readonly<Record<string, ReactNode>>;
  /** Selects the plural form; defaults to a numeric `values.count`. */
  count?: number;
}

/**
 * Renders a translated sentence whose placeholders hold rich content (code,
 * links, emphasis). Each value sits in its own <bdi> so an English identifier
 * keeps its order inside a right-to-left sentence and vice versa.
 */
export function Trans({ k, values, count }: TransProps) {
  const { t } = useI18n();
  const pluralCount =
    count ?? (typeof values?.count === "number" ? values.count : undefined);
  const template = t.template(k, pluralCount);

  const nodes: ReactNode[] = [];
  let cursor = 0;
  for (const match of template.matchAll(PLACEHOLDER_PATTERN)) {
    const index = match.index ?? 0;
    if (index > cursor) {
      nodes.push(template.slice(cursor, index));
    }
    const value = values?.[match[1]];
    if (value === undefined || value === null || value === false) {
      nodes.push(match[0]);
    } else if (typeof value === "number") {
      nodes.push(t.formatNumber(value));
    } else {
      nodes.push(<bdi key={`${match[1]}-${index}`}>{value}</bdi>);
    }
    cursor = index + match[0].length;
  }
  if (cursor < template.length) {
    nodes.push(template.slice(cursor));
  }
  return <>{nodes}</>;
}
