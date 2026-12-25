// What the order tracker says: its chrome, the short names of the steps, and
// the times. Every string carries ar, en and ku (guarded by _kurdish-coverage
// via _string-tables.ts). The words for the step an order is at are the
// shop's own (order-status narratives), not these.

import type { LocaleCode, TimelineStage } from "@scheniders/shared";

/** Timeline labels + icons per happy-path stage. Copy for the CURRENT
 *  stage comes from the merchant's narratives; these are the short rung
 *  labels the timeline itself needs. */
export const STAGE_LABEL: Record<TimelineStage, { en: string; ar: string; ku: string; icon: string }> = {
  placed: { en: "Placed", ar: "وصل الطلب", ku: "داواکاری وەرگیرا", icon: "receipt_long" },
  awaiting_confirmation: { en: "Your confirmation", ar: "تأكيدك", ku: "دڵنیاکردنەوەی تۆ", icon: "chat" },
  confirmed: { en: "Confirmed", ar: "مؤكد", ku: "دڵنیاکراوە", icon: "check_circle" },
  shipped: { en: "On the way", ar: "بالطريق", ku: "لە ڕێگایە", icon: "local_shipping" },
  delivered: { en: "Delivered", ar: "تم التسليم", ku: "پێت گەیشت", icon: "task_alt" },
};

export const TRACKER_STRINGS = {
  intro: {
    en: "Enter the phone number you ordered with. The order number is optional.",
    ar: "اكتب رقم الموبايل اللي طلبت بيه. رقم الطلب اختياري.",
    ku: "ئەو ژمارە مۆبایلەی پێی داواکاریت کردووە بنووسە. ژمارەی داواکاری ئارەزوومەندانەیە.",
  },
  /** The first half alone, where the field itself says it is optional. */
  ask: {
    en: "Enter the phone number you ordered with",
    ar: "اكتب رقم الموبايل اللي طلبت بيه",
    ku: "ئەو ژمارە مۆبایلەی پێی داواکاریت کردووە بنووسە",
  },
  phone: { en: "Phone number", ar: "رقم الموبايل", ku: "ژمارەی مۆبایل" },
  orderNumber: { en: "Order number", ar: "رقم الطلب", ku: "ژمارەی داواکاری" },
  optional: { en: "optional", ar: "اختياري", ku: "ئارەزوومەندانە" },
  yourOrders: { en: "Your latest orders", ar: "آخر طلباتك", ku: "دوایین داواکارییەکانت" },
  live: { en: "Updates by itself", ar: "تتحدّث وحدها", ku: "خۆی نوێ دەبێتەوە" },
  updated: { en: "Updated {time}", ar: "آخر تحديث {time}", ku: "دوایین نوێکردنەوە {time}" },
  changed: {
    en: "Your order {number} changed: {title}",
    ar: "تغيّرت حالة طلبك {number}: {title}",
    ku: "دۆخی داواکاری {number} گۆڕا: {title}",
  },
  find: { en: "Find order", ar: "دوّر على طلبك", ku: "داواکاری بدۆزەرەوە" },
  searching: { en: "Searching…", ar: "دا ندوّر…", ku: "گەڕان…" },
  order: { en: "Order", ar: "رقم الطلب", ku: "داواکاری" },
  progress: { en: "Order progress", ar: "مراحل الطلب", ku: "قۆناغەکانی داواکاری" },
  another: { en: "Find another order", ar: "دوّر على طلب ثاني", ku: "داواکارییەکی تر بدۆزەرەوە" },
  // One message per failure class so the shopper knows what to change.
  errInvalid: {
    en: "Check the phone number, then try again.",
    ar: "تأكّد من رقم الموبايل وجرّب مرة ثانية.",
    ku: "ژمارەی مۆبایل بپشکنە، پاشان دووبارە هەوڵ بدەرەوە.",
  },
  errNotFound: {
    en: "No order matches those details.",
    ar: "ماكو طلب بهاي المعلومات.",
    ku: "هیچ داواکارییەک بەم زانیارییانە نەدۆزرایەوە.",
  },
  errRate: {
    en: "Too many tries. Wait a few minutes, then try again.",
    ar: "جرّبت هواية مرات. انتظر كم دقيقة وجرّب مرة ثانية.",
    ku: "هەوڵدانی زۆر. چەند خولەکێک چاوەڕێ بکە، پاشان دووبارە هەوڵ بدەرەوە.",
  },
  // The day's wrong guesses for this phone or address are used up: minutes
  // of waiting will not help.
  errRateDay: {
    en: "Too many tries today. Try again tomorrow.",
    ar: "جرّبت هواية مرات اليوم. جرّب مرة ثانية باجر.",
    ku: "هەوڵدانی زۆر بۆ ئەمڕۆ. سبەی دووبارە هەوڵ بدەرەوە.",
  },
  errServer: {
    en: "We couldn't connect. Try again in a moment.",
    ar: "ما كدرنا نتصل. جرّب مرة ثانية بعد شوية.",
    ku: "نەتوانرا پەیوەندی بە ڕاژەکار بکرێت. دوای کەمێک دووبارە هەوڵ بدەرەوە.",
  },
} as const;

/** Baghdad wall-clock time with Latin digits, e.g. «10:42 ص». */
export function clockTime(ms: number, locale: LocaleCode): string {
  return new Intl.DateTimeFormat(locale === "en" ? "en" : "ar-u-nu-latn", {
    hour: "numeric",
    minute: "2-digit",
    timeZone: "Asia/Baghdad",
  }).format(new Date(ms));
}

/** «30 أكتوبر» — the day an order was placed, Baghdad time. */
export function placedDay(iso: string, locale: LocaleCode): string {
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return "";
  return new Intl.DateTimeFormat(locale === "en" ? "en" : "ar-u-nu-latn", {
    day: "numeric",
    month: "long",
    timeZone: "Asia/Baghdad",
  }).format(new Date(ms));
}
