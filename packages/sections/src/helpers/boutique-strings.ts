// =====================================================================
// Boutique strings — the small fixed words of the Boutique pieces
// =====================================================================
// Used by the colour/size picker, the stories hero and shop the look.
// Neutral wording: a clothing store sells to men and women. Every label a
// merchant sees in the editor is a section prop; these are only the words
// around them. Every key has ar, en and ku.
// =====================================================================

import type { LocaleCode } from "@scheniders/shared";

const STRINGS = {
  left_in_size: { ar: "باقي {count} من هذا الاختيار", en: "{count} left in this choice", ku: "{count} ماوە لەم هەڵبژاردنە" },
  unavailable: { ar: "{label} مو متوفر", en: "{label} is not available", ku: "{label} بەردەست نییە" },
  choose: { ar: "اختار", en: "Choose", ku: "دیاری بکە" },
  choose_first: { ar: "اختار {label} أول.", en: "Choose {label} first.", ku: "سەرەتا {label} دیاری بکە." },
  an_option: { ar: "الخيار", en: "an option", ku: "هەڵبژاردەیەک" },
  added: { ar: "انضاف للسلة", en: "Added to cart", ku: "خرایە ناو سەبەتە" },
  see_cart: { ar: "شوف السلة ({count})", en: "View cart ({count})", ku: "سەبەتە ببینە ({count})" },
  size_guide: { ar: "دليل المقاسات", en: "Size guide", ku: "ڕێبەری قەبارە" },
  story: { ar: "القصة {n} من {total}", en: "Story {n} of {total}", ku: "چیرۆکی {n} لە {total}" },
  prev: { ar: "السابق", en: "Previous", ku: "پێشوو" },
  next: { ar: "التالي", en: "Next", ku: "دواتر" },
  pause: { ar: "إيقاف", en: "Pause", ku: "وەستان" },
  play: { ar: "تشغيل", en: "Play", ku: "لێدان" },
  see_piece: { ar: "شوف القطعة", en: "See the piece", ku: "پارچەکە ببینە" },
  spot: { ar: "شوف {name}", en: "See {name}", ku: "{name} ببینە" },
} as const;

export type BoutiqueStringKey = keyof typeof STRINGS;

export function boutiqueString(
  key: BoutiqueStringKey,
  locale: LocaleCode,
  vars?: Record<string, string | number>,
): string {
  const entry = STRINGS[key];
  let out: string = entry[locale] ?? entry.ar;
  for (const [k, v] of Object.entries(vars ?? {})) out = out.split(`{${k}}`).join(String(v));
  return out;
}

/** How many pieces the look holds, with Arabic's own number forms: one
 *  piece, two pieces (the dual), three to ten pieces, eleven pieces and up.
 *  «2 قطع» reads as a slip. */
export function lookPieces(count: number, locale: LocaleCode): string {
  if (locale === "en") return count === 1 ? "1 piece in the look" : `${count} pieces in the look`;
  if (locale === "ku") return `${count} پارچە لەم ستایلە`;
  if (count === 1) return "قطعة وحدة بالإطلالة";
  if (count === 2) return "قطعتين بالإطلالة";
  if (count >= 3 && count <= 10) return `${count} قطع بالإطلالة`;
  return `${count} قطعة بالإطلالة`;
}
