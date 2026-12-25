// The fixed words around the outfit look's own pieces. Whatever a merchant
// edits is a section setting; these are the buttons and labels beside it.

import type { LocaleCode } from "@scheniders/shared";

const STRINGS = {
  shuffle: { ar: "طقم ثاني", en: "Another outfit", ku: "جلێکی تر" },
  together: { ar: "البسهم سوا", en: "Wear them together", ku: "پێکەوە لەبەریان بکە" },
  one: { ar: "قطعة وحدة تكفي", en: "One piece is enough", ku: "یەک پارچە بەسە" },
  row: { ar: "الصف {n}", en: "Row {n}", ku: "ڕیزی {n}" },
  next: { ar: "القطعة اللي بعدها", en: "Next piece", ku: "پارچەی دواتر" },
  sold_out: { ar: "خلصت", en: "Sold out", ku: "نەماوە" },
  low: { ar: "آخر {count}", en: "Last {count}", ku: "دوایین {count}" },
  total: { ar: "المجموع", en: "Total", ku: "کۆی گشتی" },
} as const;

export type OutfitStringKey = keyof typeof STRINGS;

export function outfitString(key: OutfitStringKey, locale: LocaleCode, vars?: Record<string, string | number>): string {
  let out: string = STRINGS[key][locale];
  for (const [k, v] of Object.entries(vars ?? {})) out = out.split(`{${k}}`).join(String(v));
  return out;
}
