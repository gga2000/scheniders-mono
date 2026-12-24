// =====================================================================
// Souq strings — the words the catalogue pieces say
// =====================================================================
// Used by the catalog card, the live search bar, the cart bar, the
// finder's invite card and the spec tiles. Every key has ar, en and ku;
// `{name}` style slots are filled by `souqString`.
// =====================================================================

import type { LocaleCode } from "@scheniders/shared";

const STRINGS = {
  add: { ar: "أضف", en: "Add", ku: "زیادکردن" },
  add_named: { ar: "أضف {name} للسلة", en: "Add {name} to cart", ku: "{name} بخە ناو سەبەتە" },
  more: { ar: "زيد واحد", en: "One more", ku: "یەکی تر" },
  less: { ar: "نقّص واحد", en: "One less", ku: "یەک کەم" },
  in_cart: { ar: "{count} بالسلة", en: "{count} in cart", ku: "{count} لە سەبەتە" },
  choose: { ar: "اختار", en: "Choose", ku: "هەڵبژێرە" },
  // A box is filled in the builder, never added empty (helpers/box).
  fill_box: { ar: "عبّيها", en: "Fill it", ku: "پڕی بکە" },
  left: { ar: "باقي {count}", en: "{count} left", ku: "{count} ماوە" },
  sold_out: { ar: "خلص", en: "Sold out", ku: "نەما" },
  search: { ar: "دوّر على منتج", en: "Search products", ku: "بەدوای بەرهەمدا بگەڕێ" },
  search_for: { ar: "دوّر على {name}", en: "Search {name}", ku: "بەدوای {name}دا بگەڕێ" },
  search_clear: { ar: "امسح البحث", en: "Clear search", ku: "سڕینەوەی گەڕان" },
  open_cart: { ar: "افتح السلة", en: "Open cart", ku: "سەبەتە بکەرەوە" },
  view_cart: { ar: "شوف السلة", en: "View cart", ku: "سەبەتە ببینە" },
  finder_open: { ar: "جاوب", en: "Answer", ku: "وەڵام بدەرەوە" },
  finder_close: { ar: "إغلاق", en: "Close", ku: "داخستن" },
  finder_reason: { ar: "يناسبك لأنك اخترت: {reasons}", en: "Fits because you chose: {reasons}", ku: "گونجاوە چونکە هەڵتبژارد: {reasons}" },
} as const;

export type SouqStringKey = keyof typeof STRINGS;

export function souqString(
  key: SouqStringKey,
  locale: LocaleCode,
  vars?: Record<string, string | number>,
): string {
  const entry = STRINGS[key];
  let out: string = entry[locale] ?? entry.ar;
  for (const [k, v] of Object.entries(vars ?? {})) out = out.split(`{${k}}`).join(String(v));
  return out;
}

/** «قطعة وحدة», «قطعتين», «3 قطع», «11 قطعة»: Arabic counts its nouns by
 *  the number, so a count is never one word pattern with the digit in it. */
export function itemsLabel(count: number, locale: LocaleCode): string {
  if (locale === "en") return count === 1 ? "1 item" : `${count} items`;
  if (locale === "ku") return `${count} پارچە`;
  if (count === 1) return "قطعة وحدة";
  if (count === 2) return "قطعتين";
  return count >= 3 && count <= 10 ? `${count} قطع` : `${count} قطعة`;
}
