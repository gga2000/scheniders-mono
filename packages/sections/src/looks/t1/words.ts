// The words the five looks share: around choosing a piece and adding it to the
// bag, and in the shop's footer.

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
  kind: { ar: "النوع", en: "Option", ku: "جۆر" },
  left: { ar: "باقي {count}", en: "{count} left", ku: "{count} ماوە" },
  sold_out: { ar: "خلصت", en: "Sold out", ku: "نەماوە" },
  save: { ar: "توفّر {amount}", en: "Save {amount}", ku: "{amount} پاشەکەوت دەکەیت" },
  size_guide: { ar: "دليل المقاسات", en: "Size guide", ku: "ڕێبەری قەبارە" },
  photo: { ar: "الصورة {n}", en: "Photo {n}", ku: "وێنەی {n}" },
  glass: { ar: "العدسة المكبّرة", en: "Magnifying glass", ku: "زەڕەبین" },
  about: { ar: "عن القطعة", en: "About the piece", ku: "دەربارەی پارچەکە" },
  whatsapp: { ar: "اطلبها بالواتساب", en: "Order it on WhatsApp", ku: "لە واتسئاپ داوای بکە" },
  message_us: { ar: "راسلنا واتساب", en: "Message us on WhatsApp", ku: "لە واتسئاپ نامەمان بۆ بنێرە" },
  call: { ar: "اتصل بينا", en: "Call us", ku: "پەیوەندیمان پێوە بکە" },
  licence: { ar: "رقم الإجازة", en: "Trade licence", ku: "ژمارەی مۆڵەت" },
  cod: { ar: "الدفع عند الاستلام، وتوصيل لكل المحافظات", en: "Cash on delivery, to every governorate", ku: "پارەدان لە کاتی وەرگرتن، گەیاندن بۆ هەموو پارێزگاکان" },
} as const;

export type KitWord = keyof typeof WORDS;

/** The same, said to a woman: only what Arabic says otherwise. */
const TO_HER: Partial<Record<KitWord, string>> = {
  add_named: "ضيفي {name} للسلة",
  add_one: "ضيفيها للسلة",
  add_all: "ضيفيهم للسلة",
  pick: "اختاري {option}",
  pick_all: "اختاري المقاسات",
  to_cart: "شوفي السلة",
  on_page: "شوفي خياراتها بصفحتها",
  save: "توفّرين {amount}",
  whatsapp: "اطلبيها بالواتساب",
  message_us: "راسلينا واتساب",
  call: "اتصلي بينا",
};

/** `her`: the shop speaks to women, as the abaya shop does. */
export function kitWord(key: KitWord, locale: LocaleCode, vars?: Record<string, string>, her = false): string {
  let out: string = (her && locale === "ar" && TO_HER[key]) || WORDS[key][locale];
  for (const [k, v] of Object.entries(vars ?? {})) out = out.split(`{${k}}`).join(v);
  return out;
}
