// The small fixed words of the rail look. Everything longer is a section
// field the merchant can change.

import type { LocaleCode } from "@scheniders/shared";

const STRINGS = {
  prev: { ar: "القطعة اللي قبلها", en: "Previous piece", ku: "پارچەی پێشوو" },
  next: { ar: "القطعة اللي بعدها", en: "Next piece", ku: "پارچەی دواتر" },
  all_pieces: { ar: "كل القطع", en: "All pieces", ku: "هەموو پارچەکان" },
  sold_out: { ar: "خلصت", en: "Sold out", ku: "نەماوە" },
  left: { ar: "باقي {n}", en: "{n} left", ku: "{n} ماوە" },
  cm: { ar: "{n} سم", en: "{n} cm", ku: "{n} سم" },
  menu: { ar: "القائمة", en: "Menu", ku: "مێنیو" },
  close: { ar: "إغلاق", en: "Close", ku: "داخستن" },
  search: { ar: "بحث", en: "Search", ku: "گەڕان" },
  cart: { ar: "السلة", en: "Bag", ku: "سەبەتە" },
  whatsapp: { ar: "راسلينا على واتساب", en: "Message us on WhatsApp", ku: "لە واتسئاپ نامەمان بۆ بنێرە" },
  call: { ar: "اتصلي بينا", en: "Call us", ku: "پەیوەندیمان پێوە بکە" },
  map: { ar: "افتحي الخريطة", en: "Open in maps", ku: "لە نەخشەدا بیکەرەوە" },
  cod: { ar: "الدفع عند الاستلام", en: "Cash on delivery", ku: "پارەدان لە کاتی وەرگرتن" },
  delivery: { ar: "توصيل لكل المحافظات", en: "Delivery to every governorate", ku: "گەیاندن بۆ هەموو پارێزگاکان" },
  legal_name: { ar: "الاسم القانوني", en: "Legal name", ku: "ناوی یاسایی" },
  licence: { ar: "رقم الإجازة التجارية", en: "Trade licence", ku: "ژمارەی مۆڵەتی بازرگانی" },
} as const;

export function railString(key: keyof typeof STRINGS, locale: LocaleCode, n?: number): string {
  const text: string = STRINGS[key][locale] ?? STRINGS[key].ar;
  return n === undefined ? text : text.replace("{n}", String(n));
}
