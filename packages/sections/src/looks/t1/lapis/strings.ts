// The fixed words of the Lapis look. Everything a merchant can change is a
// section prop; these are the words around them.

import type { LocaleCode } from "@scheniders/shared";

const STRINGS = {
  see_piece: { ar: "شوف القطعة", en: "See the piece", ku: "پارچەکە ببینە" },
  sold_out: { ar: "خلصت", en: "Sold out", ku: "نەماوە" },
  last_left: { ar: "باقي منها {count}", en: "{count} left", ku: "{count} ماوە" },
  find: { ar: "دوّر على قطعة", en: "Find a piece", ku: "بەدوای پارچەیەکدا بگەڕێ" },
  pieces: { ar: "القطع", en: "Pieces", ku: "پارچەکان" },
  track: { ar: "تتبّع طلبك", en: "Track your order", ku: "شوێن داواکارییەکەت بکەوە" },
  whatsapp: { ar: "راسلنا واتساب", en: "WhatsApp us", ku: "واتسئاپمان بۆ بنێرە" },
  map: { ar: "افتح بالخريطة", en: "Open in maps", ku: "لە نەخشەدا بیکەرەوە" },
  legal_name: { ar: "الاسم القانوني", en: "Legal name", ku: "ناوی یاسایی" },
  licence: { ar: "رقم الإجازة التجارية", en: "Trade licence", ku: "ژمارەی مۆڵەتی بازرگانی" },
  yes: { ar: "نعم", en: "Yes", ku: "بەڵێ" },
  no: { ar: "لا", en: "No", ku: "نەخێر" },
} as const;

export function lapisString(key: keyof typeof STRINGS, locale: LocaleCode, count?: number): string {
  const text: string = STRINGS[key][locale];
  return count === undefined ? text : text.replace("{count}", String(count));
}
