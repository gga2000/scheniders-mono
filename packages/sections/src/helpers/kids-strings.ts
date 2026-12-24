// =====================================================================
// Kids strings — the small fixed words of the Kids pieces
// =====================================================================
// Used by the age picker, the age grid, the product sheet and the cart's
// wrap line. Every label a merchant edits is a section prop; these are
// only the words around them. Every key has ar, en and ku.
// =====================================================================

import type { LocaleCode } from "@scheniders/shared";

const STRINGS = {
  how_old: { ar: "شكد عمره؟", en: "How old is the child?", ku: "تەمەنی چەندە؟" },
  child_age: { ar: "عمر الطفل بالسنين", en: "The child's age in years", ku: "تەمەنی منداڵ بە ساڵ" },
  age_is: { ar: "عمره {age}", en: "Age {age}", ku: "تەمەنی {age}" },
  all_ages: { ar: "كل الأعمار", en: "All ages", ku: "هەموو تەمەنەکان" },
  pick_age: { ar: "حرّك الشريط حتى نرتبلك اللي يناسبه", en: "Slide to see what fits", ku: "بیجووڵێنە بۆ ئەوەی گونجاو ببینیت" },
  for_age: { ar: "لعمر {age}", en: "For {age}", ku: "بۆ {age}" },
  all: { ar: "الكل", en: "All", ku: "هەموو" },
  fit_count: { ar: "{n} من المنتجات تناسب عمر {age}", en: "{n} things for {age}", ku: "{n} شت بۆ تەمەنی {age}" },
  fit_one: { ar: "منتج واحد يناسب عمر {age}", en: "1 thing for {age}", ku: "1 شت بۆ تەمەنی {age}" },
  count_all: { ar: "عدد المنتجات بالمتجر: {n}", en: "{n} things in the store", ku: "{n} شت لە فرۆشگا" },
  none_for_age: { ar: "ماكو شي لهذا العمر بهالقسم.", en: "Nothing for this age here.", ku: "هیچ شتێک بۆ ئەم تەمەنە لێرە نییە." },
  suits: { ar: "يناسب من {from} إلى {to}.", en: "Suits {from} to {to}.", ku: "گونجاوە لە {from} بۆ {to}." },
  suits_one: { ar: "يناسب عمر {age}.", en: "Suits {age}.", ku: "گونجاوە بۆ {age}." },
  suggested_for: { ar: "مقترح لعمر {age}", en: "Suggested for {age}", ku: "پێشنیار بۆ {age}" },
  fits: { ar: "يناسبه", en: "Fits", ku: "گونجاوە" },
  size_hint: {
    ar: "الاقتراح من جدول القياسات مال المتجر، والطفل ممكن يكون أكبر أو أصغر من عمره.",
    en: "The suggestion comes from the store's size chart; children can be bigger or smaller than their age.",
    ku: "پێشنیارەکە لە خشتەی قەبارەی فرۆشگاوەیە؛ منداڵ دەکرێت گەورەتر یان بچووکتر بێت.",
  },
  pick_option: { ar: "اختار {name}", en: "Choose {name}", ku: "{name} هەڵبژێرە" },
  wrap: { ar: "غلّفها هدية", en: "Gift wrap it", ku: "بیپێچەوە وەک دیاری" },
  wrap_price: { ar: "+{price} للقطعة", en: "+{price} per piece", ku: "+{price} بۆ هەر پارچەیەک" },
  wrap_free: { ar: "مجاناً", en: "Free", ku: "بەخۆڕایی" },
  wrapped: { ar: "مغلفة هدية", en: "Gift wrapped", ku: "پێچراوە وەک دیاری" },
  add: { ar: "أضف للسلة", en: "Add to cart", ku: "زیادکردن بۆ سەبەتە" },
  add_name: { ar: "أضف {name} للسلة", en: "Add {name} to cart", ku: "{name} زیاد بکە بۆ سەبەتە" },
  added: { ar: "انضافت للسلة", en: "Added to cart", ku: "زیادکرا" },
  open_name: { ar: "شوف {name}", en: "See {name}", ku: "{name} ببینە" },
  sold_out: { ar: "خلصت", en: "Sold out", ku: "نەماوە" },
  close: { ar: "إغلاق", en: "Close", ku: "دابخە" },
  full_page: { ar: "كل التفاصيل", en: "All the details", ku: "هەموو وردەکارییەکان" },
} as const;

export type KidsStringKey = keyof typeof STRINGS;

export function kidsString(key: KidsStringKey, locale: LocaleCode, vars?: Record<string, string | number>): string {
  const entry = STRINGS[key];
  let out: string = entry[locale] ?? entry.ar;
  if (vars) for (const [k, v] of Object.entries(vars)) out = out.split(`{${k}}`).join(String(v));
  return out;
}
