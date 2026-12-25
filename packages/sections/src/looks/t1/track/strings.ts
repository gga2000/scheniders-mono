// The fixed words of the Track look (مضمار). Everything a merchant can edit
// is a section prop; these are the labels around it. ar, en and ku for each.

import type { LocaleCode } from "@scheniders/shared";
import { formatCount } from "../../../helpers/format";

const STRINGS = {
  pick_lane: { ar: "اختار خطّك", en: "Pick your lane", ku: "هێڵی خۆت هەڵبژێرە" },
  your_lane: { ar: "خطّك", en: "Your lane", ku: "هێڵی تۆ" },
  take_lane: { ar: "افتح خط {label}", en: "Open lane {label}", ku: "هێڵی {label} بکەرەوە" },
  close_lane: { ar: "سكّر خط {label}", en: "Close lane {label}", ku: "هێڵی {label} دابخە" },
  close: { ar: "سكّر", en: "Close", ku: "داخستن" },
  more_sizes: { ar: "مقاسات أكثر", en: "More sizes", ku: "قەبارەی زیاتر" },
  more_lanes: { ar: "أقسام أكثر", en: "More sections", ku: "بەشی زیاتر" },
  add: { ar: "أضف للسلة", en: "Add to cart", ku: "بخە سەبەتەوە" },
  added: { ar: "صار بالسلة", en: "In your cart", ku: "لە سەبەتەدایە" },
  choose_colour: { ar: "اختار اللون", en: "Choose a colour", ku: "ڕەنگ هەڵبژێرە" },
  choose_size: { ar: "اختار المقاس", en: "Choose a size", ku: "قەبارە هەڵبژێرە" },
  size: { ar: "المقاس", en: "Size", ku: "قەبارە" },
  sizes: { ar: "المقاسات", en: "Sizes", ku: "قەبارەکان" },
  size_out: { ar: "خلص", en: "sold out", ku: "نەماوە" },
  sold_out: { ar: "خلص", en: "Sold out", ku: "نەماوە" },
  left: { ar: "باقي {count}", en: "{count} left", ku: "{count} ماوە" },
  sections: { ar: "الأقسام", en: "Sections", ku: "بەشەکان" },
  whatsapp: { ar: "راسلنا واتساب", en: "WhatsApp us", ku: "لە واتسئاپ بنووسە" },
  call: { ar: "اتصل بينا", en: "Call us", ku: "پەیوەندیمان پێوە بکە" },
  address: { ar: "العنوان", en: "Address", ku: "ناونیشان" },
  map: { ar: "افتح بالخريطة", en: "Open in maps", ku: "لە نەخشەدا بیکەرەوە" },
  follow: { ar: "تابعنا", en: "Follow us", ku: "فۆڵۆمان بکە" },
  cod: { ar: "الدفع عند الاستلام", en: "Cash on delivery", ku: "پارەدان لە کاتی وەرگرتن" },
  everywhere: { ar: "توصيل لكل المحافظات", en: "Delivery to every governorate", ku: "گەیاندن بۆ هەموو پارێزگاکان" },
} as const;

export type TrackStringKey = keyof typeof STRINGS;

export function trackString(key: TrackStringKey, locale: LocaleCode, vars?: Record<string, string | number>): string {
  let out: string = STRINGS[key][locale] ?? STRINGS[key].ar;
  for (const [k, v] of Object.entries(vars ?? {})) out = out.split(`{${k}}`).join(String(v));
  return out;
}

/** «قطعة وحدة», «قطعتين», «5 قطع»: how many products run in a lane. */
export function pieces(count: number, locale: LocaleCode): string {
  if (locale === "ku") return `${count} پارچە`;
  return locale === "en"
    ? formatCount(count, locale, { one: "{count} piece", other: "{count} pieces" })
    : formatCount(count, locale, { one: "قطعة وحدة", two: "قطعتين", few: "{count} قطع", many: "{count} قطعة", other: "{count} قطعة" });
}
