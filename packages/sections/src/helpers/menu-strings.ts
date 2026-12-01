// =====================================================================
// Menu strings — the small fixed words of the Menu pieces
// =====================================================================
// Used by the box builder and the menu list. Headings and other words a
// merchant sees in the editor are section props they can reword; these
// are only the labels around them. Every key has ar, en and ku.
// =====================================================================

import type { LocaleCode } from "@scheniders/shared";

const STRINGS = {
  filled: { ar: "{n} من {total}", en: "{n} of {total}", ku: "{n} لە {total}" },
  finish: { ar: "كمّلها إلي", en: "Fill the rest for me", ku: "بۆم پڕبکەرەوە" },
  left: { ar: "باقي {pieces}", en: "{pieces} to go", ku: "{pieces} ماوە" },
  // The cart is «السلة» everywhere else (the cart bar, the cart page).
  add_box: { ar: "أضف العلبة للسلة", en: "Add the box to the cart", ku: "قوتووەکە بخە ناو سەبەتە" },
  added: { ar: "انضافت للسلة", en: "Added to the cart", ku: "خرایە ناو سەبەتە" },
  // A box's own page sends the shopper to the builder (helpers/box).
  fill_box: { ar: "عبّي العلبة", en: "Fill the box", ku: "قوتووەکە پڕبکەرەوە" },
  slot: { ar: "خانة {n}", en: "Slot {n}", ku: "شوێنی {n}" },
  take_out: { ar: "شيل {name} من الخانة {n}", en: "Take {name} out of slot {n}", ku: "{name} لە شوێنی {n} دەربهێنە" },
  put_in: { ar: "حط {name} بالعلبة", en: "Put {name} in the box", ku: "{name} بخە ناو قوتووەکە" },
  box_size: { ar: "حجم العلبة", en: "Box size", ku: "قەبارەی قوتوو" },
  sold_out: { ar: "خلص اليوم", en: "Sold out today", ku: "ئەمڕۆ نەما" },
  add: { ar: "أضف {name}", en: "Add {name}", ku: "{name} زیاد بکە" },
  less: { ar: "نقّص {name}", en: "One less {name}", ku: "{name} کەم بکەرەوە" },
  more: { ar: "زيّد {name}", en: "One more {name}", ku: "{name} زیاد بکە" },
  sections: { ar: "أقسام المنيو", en: "Menu sections", ku: "بەشەکانی مێنیو" },
  options: { ar: "يختلف حسب الاختيار", en: "Choose options", ku: "هەڵبژاردن" },
} as const;

export type MenuStringKey = keyof typeof STRINGS;

export function menuString(
  key: MenuStringKey,
  locale: LocaleCode,
  vars?: Record<string, string | number>,
): string {
  const entry = STRINGS[key];
  let out: string = entry[locale] ?? entry.ar;
  for (const [k, v] of Object.entries(vars ?? {})) out = out.split(`{${k}}`).join(String(v));
  return out;
}

/** «9 قطع», «16 قطعة», «قطعتين»: Arabic counts its nouns by the number. */
export function piecesLabel(n: number, locale: LocaleCode): string {
  if (locale === "en") return n === 1 ? "1 piece" : `${n} pieces`;
  if (locale === "ku") return `${n} پارچە`;
  if (n === 1) return "قطعة وحدة";
  if (n === 2) return "قطعتين";
  return n <= 10 ? `${n} قطع` : `${n} قطعة`;
}
