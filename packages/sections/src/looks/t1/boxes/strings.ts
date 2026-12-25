// The fixed words of the Boxes look («علبة»). What a merchant can change is a
// section prop; these are only the words around them. Every key has ar, en, ku.

import type { LocaleCode } from "@scheniders/shared";

const STRINGS = {
  // The departments section in a store that has no departments yet.
  no_departments: { ar: "كلشي بعلبته", en: "Everything in its box", ku: "هەموو شتێک لە سندوقی خۆیدا" },
} as const;

export function boxString(key: keyof typeof STRINGS, locale: LocaleCode): string {
  return STRINGS[key][locale];
}
