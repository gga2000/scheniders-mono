import type { LocaleCode } from "@scheniders/shared";

// The words of the shop's price list: the page its link opens and its picture.
export const LIST_STRINGS = {
  title: { en: "Price list", ar: "قائمة الأسعار", ku: "لیستی نرخەکان" },
  todayPlain: { en: "Prices today", ar: "أسعار اليوم", ku: "نرخەکانی ئەمڕۆ" },
  today: { en: "Prices today, {day}", ar: "أسعار اليوم، {day}", ku: "نرخەکانی ئەمڕۆ، {day}" },
  dated: { en: "Prices on {day}, in Iraqi dinars", ar: "أسعار {day}، بالدينار العراقي", ku: "نرخەکانی {day}، بە دیناری عێراقی" },
  /** What a school notebook's label asks for. */
  labelName: { en: "Name", ar: "الاسم", ku: "ناو" },
  labelSubject: { en: "Subject", ar: "المادة", ku: "بابەت" },
  labelDate: { en: "Date", ar: "التاريخ", ku: "بەروار" },
  wholesale: { en: "Wholesale prices", ar: "أسعار الجملة", ku: "نرخی کۆ" },
  wholesaleDated: { en: "Wholesale prices on {day}, in Iraqi dinars", ar: "أسعار الجملة {day}، بالدينار العراقي", ku: "نرخی کۆی {day}، بە دیناری عێراقی" },
  onlyHolders: { en: "Only people with this link see these prices", ar: "هاي الأسعار بس للي عنده هذا الرابط", ku: "ئەم نرخانە تەنها بۆ ئەوانەیە کە ئەم لینکەیان هەیە" },
  scan: { en: "Scan the code for the latest prices", ar: "امسح الكود وشوف أحدث الأسعار", ku: "کۆدەکە سکان بکە و نوێترین نرخەکان ببینە" },
  from: { en: "from", ar: "من", ku: "لە" },
  atLeast: { en: "from {count}", ar: "من {count}", ku: "لە {count}وە" },
  soldOut: { en: "Sold out", ar: "خلص", ku: "نەماوە" },
  add: { en: "Add {name}", ar: "ضيف {name}", ku: "{name} زیاد بکە" },
  less: { en: "One less {name}", ar: "نقّص {name}", ku: "{name} کەم بکە" },
  pick: { en: "Pick one of {name}", ar: "اختار من {name}", ku: "لە {name} هەڵبژێرە" },
  close: { en: "Close", ar: "إغلاق", ku: "داخستن" },
  order: { en: "Order {count}", ar: "اطلب {count}", ku: "داوا بکە {count}" },
  orderPlain: { en: "Order", ar: "اطلب", ku: "داوا بکە" },
  short: { en: "{count} more {name} for the wholesale price", ar: "باقي {count} من {name} حتى يوصل سعر الجملة", ku: "{count} ی تر لە {name} بۆ نرخی کۆ" },
  sendOrder: { en: "Send the order on WhatsApp", ar: "دز الطلب على واتساب", ku: "داواکارییەکە بە واتساپ بنێرە" },
  empty: { en: "No products on this list yet", ar: "ماكو منتجات بهذي القائمة هسه", ku: "هێشتا هیچ بەرهەمێک لەم لیستەدا نییە" },
  send: { en: "{shop}'s prices today", ar: "هاي أسعار {shop} اليوم", ku: "نرخەکانی ئەمڕۆی {shop}" },
  sendWholesale: { en: "{shop}'s wholesale prices", ar: "أسعار الجملة من {shop}", ku: "نرخی کۆی {shop}" },
  store: { en: "Open the store", ar: "افتح المتجر", ku: "فرۆشگاکە بکەرەوە" },
} as const;

export type PriceListString = keyof typeof LIST_STRINGS;

export function priceListString(key: PriceListString, locale: LocaleCode, vars: Record<string, string | number> = {}): string {
  return LIST_STRINGS[key][locale].replace(/\{(\w+)\}/g, (_, name: string) => String(vars[name] ?? ""));
}

/** «قطعة» as Arabic counts it: 1 قطعة، 3 قطع، 12 قطعة. */
export function piecesText(count: number, locale: LocaleCode): string {
  if (locale === "en") return count === 1 ? "1 piece" : `${count} pieces`;
  if (locale === "ku") return `${count} پارچە`;
  if (count === 1) return "قطعة وحدة";
  if (count === 2) return "قطعتين";
  return count <= 10 ? `${count} قطع` : `${count} قطعة`;
}

const DAY_LOCALE: Record<LocaleCode, string> = { ar: "ar-IQ-u-nu-latn", ku: "ckb-IQ-u-nu-latn", en: "en-GB" };

/** «24 كانون الأول», in Baghdad. */
export function priceListDay(now: Date, locale: LocaleCode): string {
  return new Intl.DateTimeFormat(DAY_LOCALE[locale], { day: "numeric", month: "long", timeZone: "Asia/Baghdad" }).format(now);
}
