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
  on_delivery: { ar: "كاش عند الاستلام", en: "Cash on delivery", ku: "کاش لە کاتی وەرگرتن" },
} as const satisfies Record<string, I18nString>;

export function t4String(key: keyof typeof STRINGS, locale: LocaleCode): string {
  return resolveI18n(STRINGS[key], locale);
}
