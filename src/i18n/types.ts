/**
 * The languages MoleCode speaks, as types only (so type modules can use them without depending
 * on the registry and its catalogs). `LANGUAGES` in ./languages must have exactly one entry per
 * code here, and each entry one strings file in ./locales; the compiler enforces both.
 */
export type LanguageCode = "en" | "he";

/** A stored language choice: a concrete language, or "auto" to follow the system locale. */
export type LanguagePreference = "auto" | LanguageCode;
