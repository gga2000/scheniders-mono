// =====================================================================
// store-date — a day and a time as the store's shoppers read them
// =====================================================================
// No React. Baghdad's calendar and clock, Latin digits like every price in
// the store, and the month names used in Iraq («30 تشرين الأول», not
// «30 أكتوبر»). The Kurdish names are written here: Chrome has no Kurdish
// dates and prints them in the phone's own language instead.
// =====================================================================

import type { LocaleCode } from "@scheniders/shared";

const BAGHDAD = "Asia/Baghdad";
const TAG = { ar: "ar-IQ-u-nu-latn", en: "en-GB" } as const;

/** From Sunday, as Date counts them. */
const KU_DAYS = ["یەکشەممە", "دووشەممە", "سێشەممە", "چوارشەممە", "پێنجشەممە", "هەینی", "شەممە"];
const KU_MONTHS = [
  "کانوونی دووەم",
  "شوبات",
  "ئازار",
  "نیسان",
  "ئایار",
  "حوزەیران",
  "تەمووز",
  "ئاب",
  "ئەیلوول",
  "تشرینی یەکەم",
  "تشرینی دووەم",
  "کانوونی یەکەم",
];

/** The Baghdad calendar day of an instant, as midnight UTC of that day. */
export function baghdadDay(at: Date): Date {
  const iso = new Intl.DateTimeFormat("en-CA", {
    timeZone: BAGHDAD,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(at);
  return new Date(`${iso}T00:00:00Z`);
}

/** «الجمعة», «30 تشرين الأول», or both. */
export function dateText(at: Date, locale: LocaleCode, show: "weekday" | "date" | "weekday and date"): string {
  if (locale === "ku") {
    const day = baghdadDay(at);
    const weekday = KU_DAYS[day.getUTCDay()];
    const date = `${day.getUTCDate()}ی ${KU_MONTHS[day.getUTCMonth()]}`;
    return show === "weekday" ? weekday : show === "date" ? date : `${weekday}، ${date}`;
  }
  return new Intl.DateTimeFormat(TAG[locale], {
    timeZone: BAGHDAD,
    ...(show === "date" ? {} : { weekday: "long" }),
    ...(show === "weekday" ? {} : { day: "numeric", month: "long" }),
  }).format(at);
}

/** «10:42 ص»; Kurdish by the 24-hour clock. */
export function clockText(at: Date, locale: LocaleCode): string {
  return new Intl.DateTimeFormat(locale === "ku" ? TAG.en : TAG[locale], {
    timeZone: BAGHDAD,
    minute: "2-digit",
    ...(locale === "ku" ? { hour: "2-digit", hourCycle: "h23" } : { hour: "numeric", hour12: true }),
  }).format(at);
}
