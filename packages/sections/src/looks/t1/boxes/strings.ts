// The fixed words of the Boxes look («علبة»). What a merchant can change is a
// section prop; these are only the words around them. Every key has ar, en, ku.

import type { LocaleCode } from "@scheniders/shared";

const STRINGS = {
  // The departments section in a store that has no departments yet.
  no_departments: { ar: "كلشي بعلبته", en: "Everything in its box", ku: "هەموو شتێک لە سندوقی خۆیدا" },
  no_departments_sub: { ar: "تختار وتطلب، وتدفع بس لما يوصلك الطلب.", en: "Choose and order. You pay when it arrives.", ku: "هەڵبژێرە و داوا بکە. تەنها کە گەیشت پارە دەدەیت." },
  sizes: { ar: "المقاسات", en: "Sizes", ku: "قەبارەکان" },
  whatsapp: { ar: "راسلنا واتساب", en: "WhatsApp us", ku: "لە واتسئاپ بنووسە" },
  call: { ar: "اتصل بينا", en: "Call us", ku: "پەیوەندیمان پێوە بکە" },
  address: { ar: "العنوان", en: "Address", ku: "ناونیشان" },
  map: { ar: "افتح الخريطة", en: "Open the map", ku: "نەخشەکە بکەرەوە" },
  follow: { ar: "تابعنا", en: "Follow us", ku: "فۆڵۆمان بکە" },
  legal_name: { ar: "الاسم القانوني", en: "Legal name", ku: "ناوی یاسایی" },
  licence: { ar: "رقم الإجازة", en: "Trade licence", ku: "ژمارەی مۆڵەت" },
} as const;

export function boxString(key: keyof typeof STRINGS, locale: LocaleCode): string {
  return STRINGS[key][locale];
}

/** «3 قطع»: the count on a lid, with Arabic's own number forms. */
export function pieceCount(n: number, locale: LocaleCode): string {
  if (locale === "en") return n === 1 ? "1 piece" : `${n} pieces`;
  if (locale === "ku") return `${n} پارچە`;
  if (n === 1) return "قطعة وحدة";
  if (n === 2) return "قطعتين";
  return n <= 10 ? `${n} قطع` : `${n} قطعة`;
}
