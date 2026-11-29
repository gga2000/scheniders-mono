// =====================================================================
// Beauty strings — the words the Beauty pieces say
// =====================================================================
// Used by the need tiles, the colour-field hero, the routine bundle, the
// ingredient rings and the how-to steps. Arabic speaks to a woman by
// default, as the template does («اطلبي»); every label a merchant sees in
// the editor is a section prop they can reword, and these are only the
// small fixed words around them. Every key has ar, en and ku.
// =====================================================================

import type { LocaleCode } from "@scheniders/shared";

const STRINGS = {
  clear_need: { ar: "امسحي", en: "Clear", ku: "سڕینەوە" },
  slide: { ar: "المنتج {n} من {total}", en: "Product {n} of {total}", ku: "بەرهەمی {n} لە {total}" },
  step: { ar: "الخطوة {n}", en: "Step {n}", ku: "هەنگاوی {n}" },
  step_off: { ar: "شيلي {name} من الروتين", en: "Take {name} out of the routine", ku: "{name} لاببە" },
  step_on: { ar: "رجّعي {name} للروتين", en: "Put {name} back in the routine", ku: "{name} بگەڕێنەوە" },
  save: { ar: "توفّرين {amount}", en: "You save {amount}", ku: "{amount} پاشەکەوت دەکەیت" },
  all_steps: { ar: "السعر الخاص بس ويا كل الخطوات", en: "The special price needs every step", ku: "نرخی تایبەت تەنها بە هەموو هەنگاوەکان" },
  add_routine: { ar: "أضيفي الروتين للسلة", en: "Add the routine to cart", ku: "ڕووتینەکە بخە سەبەتە" },
  added: { ar: "انضاف للسلة", en: "Added to cart", ku: "زیادکرا" },
  sold_out: { ar: "خلص", en: "Sold out", ku: "نەما" },
  morning: { ar: "الصبح", en: "Morning", ku: "بەیانی" },
  night: { ar: "بالليل", en: "Night", ku: "شەو" },
} as const;

export type BeautyStringKey = keyof typeof STRINGS;

export function beautyString(
  key: BeautyStringKey,
  locale: LocaleCode,
  vars?: Record<string, string | number>,
): string {
  const entry = STRINGS[key];
  let out: string = entry[locale] ?? entry.ar;
  for (const [k, v] of Object.entries(vars ?? {})) out = out.split(`{${k}}`).join(String(v));
  return out;
}
