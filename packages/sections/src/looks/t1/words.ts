// The words around adding a piece to the bag, the same in the five looks.

import type { LocaleCode } from "@scheniders/shared";

const WORDS = {
  add_named: { ar: "ضيف {name} للسلة", en: "Add {name} to the bag", ku: "{name} بخە سەبەتەوە" },
  add_one: { ar: "ضيفها للسلة", en: "Add to the bag", ku: "بیخە سەبەتەوە" },
  add_all: { ar: "ضيفهم للسلة", en: "Add them to the bag", ku: "هەموویان بخە سەبەتەوە" },
  pick: { ar: "اختار {option}", en: "Pick a {option}", ku: "{option} هەڵبژێرە" },
  pick_all: { ar: "اختار المقاسات", en: "Pick your sizes", ku: "قەبارەکان هەڵبژێرە" },
  missing: { ar: "باقي {option}: {name}", en: "{option} needed: {name}", ku: "{option} ماوە: {name}" },
  added: { ar: "صارت بالسلة", en: "In your bag", ku: "چوونە ناو سەبەتەوە" },
  to_cart: { ar: "شوف السلة", en: "See the bag", ku: "سەبەتەکە ببینە" },
  on_page: { ar: "شوف خياراتها بصفحتها", en: "See its options on its page", ku: "هەڵبژاردنەکانی لە پەڕەکەی ببینە" },
  cod: { ar: "الدفع عند الاستلام، وتوصيل لكل المحافظات", en: "Cash on delivery, to every governorate", ku: "پارەدان لە کاتی وەرگرتن، گەیاندن بۆ هەموو پارێزگاکان" },
} as const;

export type KitWord = keyof typeof WORDS;

export function kitWord(key: KitWord, locale: LocaleCode, vars?: Record<string, string>): string {
  let out: string = WORDS[key][locale];
  for (const [k, v] of Object.entries(vars ?? {})) out = out.split(`{${k}}`).join(v);
  return out;
}
