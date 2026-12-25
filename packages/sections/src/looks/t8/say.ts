// The few words these looks say themselves, in the shop's three languages.

import type { LocaleCode } from "@scheniders/shared";

export const say = (locale: LocaleCode, ar: string, en: string, ku: string) => (locale === "en" ? en : locale === "ku" ? ku : ar);
