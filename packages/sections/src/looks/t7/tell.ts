import { resolveI18n, type LocaleCode } from "@scheniders/shared";

/** The looks' own words, in all three languages of the store. */
export const tell = (locale: LocaleCode, ar: string, en: string, ku: string): string => resolveI18n({ ar, en, ku }, locale);
