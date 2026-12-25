// The fixed words around the outfit look's own pieces. Whatever a merchant
// edits is a section setting; these are the buttons and labels beside it.

import type { LocaleCode } from "@scheniders/shared";

const STRINGS = {
  shuffle: { ar: "طقم ثاني", en: "Another outfit", ku: "جلێکی تر" },
  together: { ar: "البسهم سوا", en: "Wear them together", ku: "پێکەوە لەبەریان بکە" },
  one: { ar: "قطعة وحدة تكفي", en: "One piece is enough", ku: "یەک پارچە بەسە" },
  add_one: { ar: "ضيفها للسلة", en: "Add it to the bag", ku: "بیخە سەبەتەوە" },
  row: { ar: "الصف {n}", en: "Row {n}", ku: "ڕیزی {n}" },
  next: { ar: "القطعة اللي بعدها", en: "Next piece", ku: "پارچەی دواتر" },
  prev: { ar: "القطعة اللي قبلها", en: "Previous piece", ku: "پارچەی پێشوو" },
  pick_title: { ar: "اختار المقاسات", en: "Pick your sizes", ku: "قەبارەکان هەڵبژێرە" },
  missing: { ar: "باقي {option}: {name}", en: "{option} needed: {name}", ku: "{option} ماوە: {name}" },
  add_all: { ar: "ضيفهم للسلة", en: "Add them to the bag", ku: "هەموویان بخە سەبەتەوە" },
  added: { ar: "صارت بالسلة", en: "In your bag", ku: "چوونە ناو سەبەتەوە" },
  to_cart: { ar: "شوف السلة", en: "See the bag", ku: "سەبەتەکە ببینە" },
  on_page: { ar: "شوف خياراتها بصفحتها", en: "See its options on its page", ku: "هەڵبژاردنەکانی لە پەڕەکەی ببینە" },
  sold_out: { ar: "خلصت", en: "Sold out", ku: "نەماوە" },
  low: { ar: "آخر {count}", en: "Last {count}", ku: "دوایین {count}" },
  cod: { ar: "الدفع عند الاستلام، وتوصيل لكل المحافظات", en: "Cash on delivery, to every governorate", ku: "پارەدان لە کاتی وەرگرتن، گەیاندن بۆ هەموو پارێزگاکان" },
  total: { ar: "المجموع", en: "Total", ku: "کۆی گشتی" },
  whatsapp: { ar: "راسلنا واتساب", en: "Message us on WhatsApp", ku: "لە واتسئاپ نامەمان بۆ بنێرە" },
  call: { ar: "اتصل بينا", en: "Call us", ku: "پەیوەندیمان پێوە بکە" },
  address: { ar: "العنوان", en: "Address", ku: "ناونیشان" },
  license: { ar: "رقم الإجازة", en: "Trade licence", ku: "ژمارەی مۆڵەت" },
} as const;

export type OutfitStringKey = keyof typeof STRINGS;

export function outfitString(key: OutfitStringKey, locale: LocaleCode, vars?: Record<string, string | number>): string {
  let out: string = STRINGS[key][locale];
  for (const [k, v] of Object.entries(vars ?? {})) out = out.split(`{${k}}`).join(String(v));
  return out;
}
