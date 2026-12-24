import { resolveI18n, type I18nString, type LocaleCode } from "@scheniders/shared";

/** The few fixed words these looks draw themselves (the rest are merchant fields). */
const STRINGS = {
  basket: { ar: "السلة", en: "Cart", ku: "سەبەتە" },
  add_all: { ar: "ضيف الكل للسلة", en: "Add all to cart", ku: "هەمووی بخە ناو سەبەتە" },
  added_all: { ar: "انضافت للسلة", en: "Added to your cart", ku: "خرایە ناو سەبەتە" },
  not_found: { ar: "ما لكيناه عدنا", en: "We don't have it", ku: "لامان نییە" },
  sold_out: { ar: "خلص", en: "Sold out", ku: "نەما" },
  remove_line: { ar: "شيل السطر", en: "Remove this line", ku: "ئەم دێڕە لاببە" },
  add_line: { ar: "ضيف للقائمة", en: "Add to the list", ku: "بۆ لیستەکە زیاد بکە" },
  choose: { ar: "اختار", en: "Choose", ku: "هەڵبژێرە" },
  open_product: { ar: "شوف التفاصيل", en: "See details", ku: "وردەکاری ببینە" },
  whatsapp: { ar: "راسلنا واتساب", en: "WhatsApp us", ku: "واتساپمان بۆ بنێرە" },
  room_plan: { ar: "خريطة البيت", en: "House plan", ku: "نەخشەی ماڵ" },
  shop_name: { ar: "الاسم", en: "Name", ku: "ناو" },
  phone: { ar: "الموبايل", en: "Phone", ku: "مۆبایل" },
  address: { ar: "العنوان", en: "Address", ku: "ناونیشان" },
  payment: { ar: "الدفع", en: "Payment", ku: "پارەدان" },
  wall_width: { ar: "عرض الحايط", en: "Wall width", ku: "پانیی دیوار" },
  wall_colour: { ar: "لون الحايط", en: "Wall colour", ku: "ڕەنگی دیوار" },
  cm: { ar: "{n} سم", en: "{n} cm", ku: "{n} سم" },
  fits: { ar: "يوسع، ويبقى {n} سم", en: "It fits, with {n} cm to spare", ku: "جێی دەبێتەوە، {n} سم دەمێنێتەوە" },
  fits_exactly: { ar: "يوسع بالضبط", en: "It fits exactly", ku: "بە تەواوی جێی دەبێتەوە" },
  too_wide: { ar: "ما يوسع، زايد {n} سم", en: "Too wide by {n} cm", ku: "جێی نابێتەوە، {n} سم زیادە" },
  pick_a_piece: { ar: "اختار قطعة", en: "Pick a piece", ku: "پارچەیەک هەڵبژێرە" },
  take_off: { ar: "شيل {name} من السفرة", en: "Take {name} off the table", ku: "{name} لە سفرە لاببە" },
  table_empty: { ar: "السفرة فارغة", en: "The table is empty", ku: "سفرەکە بەتاڵە" },
  add_table: { ar: "ضيف السفرة للسلة", en: "Add the table to cart", ku: "سفرەکە بخە ناو سەبەتە" },
  add_dish: { ar: "ضيف المكونات للسلة", en: "Add the ingredients", ku: "پێکهاتەکان بخە ناو سەبەتە" },
  at_home: { ar: "عندي بالبيت", en: "I have it at home", ku: "لە ماڵ هەمە" },
  card_lines: { ar: "جمل جاهزة", en: "Ready lines", ku: "ڕستەی ئامادە" },
  card_hint: { ar: "اكتب اللي بقلبك…", en: "Write what you feel…", ku: "ئەوەی لە دڵتدایە بنووسە…" },
  card_label: { ar: "كلام الكارت", en: "The words on the card", ku: "قسەی سەر کارتەکە" },
  write_here: { ar: "اضغط واكتب هنا", en: "Tap and write here", ku: "دەست لێ بدە و لێرە بنووسە" },
  wipe: { ar: "امسح الورقة", en: "Clear the page", ku: "پەڕەکە بسڕەوە" },
  tool_pen: { ar: "قلم حبر", en: "Fountain pen", ku: "قەڵەمی مەرەکەب" },
  tool_pencil: { ar: "قلم رصاص", en: "Pencil", ku: "قەڵەمی ڕەساس" },
  tool_marker: { ar: "ماركر", en: "Marker", ku: "مارکەر" },
  ink: { ar: "لون الحبر", en: "Ink colour", ku: "ڕەنگی مەرەکەب" },
  size: { ar: "القياس", en: "Size", ku: "قەبارە" },
  on_delivery: { ar: "كاش عند الاستلام", en: "Cash on delivery", ku: "کاش لە کاتی وەرگرتن" },
} as const satisfies Record<string, I18nString>;

export function t4String(key: keyof typeof STRINGS, locale: LocaleCode, vars: Record<string, string | number> = {}): string {
  return resolveI18n(STRINGS[key], locale).replace(/\{(\w+)\}/g, (_, name: string) => String(vars[name] ?? ""));
}
