"use client";

import { resolveI18n, type I18nString } from "@scheniders/shared";
import { useLanguage } from "@/hooks/use-language";

/** Says a look's own words in the merchant's language. */
export function useSay(): (words: I18nString) => string {
    const { language } = useLanguage();
    return (words) => resolveI18n(words, language);
}
