/*
 * One way to write money, counts and days in the console.
 *
 * The same wallet read "43,800 IQD", "44K", "IQD 43,800" and "0IQD" on four
 * screens, and a day read "11/15/2026", "Nov 15" or "5mo ago". Staff compare
 * numbers across screens, so each kind of number is written one way: whole
 * dinars with commas and " IQD" after, and days as "Sun 15 Nov" in Baghdad
 * time, with the year only when it is not this year. Something that happened
 * in the last day reads "12 min ago" or "5 h ago"; anything older is its day.
 */

import { addDays, dayOf, trialClock } from "./baghdad-day";
import type { ConsoleLang } from "./console-lang";

const WHOLE = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });

/*
 * A plus or minus sign has no direction of its own, so inside an Arabic line it
 * jumped to the far end of its number ("1,500-"). This unseen left-to-right mark
 * in front keeps it where it belongs. A number with no sign has none.
 */
const KEEP_SIGN = "\u200E";

function whole(n: number): string {
  const rounded = Math.round(n) || 0;
  return rounded < 0 ? `${KEEP_SIGN}${WHOLE.format(rounded)}` : WHOLE.format(rounded);
}

/** 43800 -> "43,800 IQD". IQD has no smaller unit, so a fraction is rounded away. */
export function formatIQD(amount: number): string {
  return `${whole(amount)} IQD`;
}

/** A change of money: 25000 -> "+25,000 IQD", -4000 -> "-4,000 IQD", 0 -> "0 IQD". */
export function formatSignedIQD(amount: number): string {
  return Math.round(amount) > 0 ? `${KEEP_SIGN}+${formatIQD(amount)}` : formatIQD(amount);
}

/*
 * Inside an Arabic line "25,000 IQD" read "IQD 25,000": the number goes with
 * the Arabic around it, the three letters do not, so the two changed places.
 * The same unseen mark after the number holds them together. t() does this to
 * every Arabic line; the lines lib/ writes without t() use iqdAr().
 */
export function keepAmounts(arabic: string): string {
  return arabic.replace(/(\d) (?=IQD\b)/g, `$1${KEEP_SIGN} `);
}

/** formatIQD for the middle of an Arabic line. */
export function iqdAr(amount: number): string {
  return keepAmounts(formatIQD(amount));
}

/** 5445 -> "5,445". */
export function formatCount(n: number): string {
  return whole(n);
}

const BAGHDAD = "Asia/Baghdad";
/*
 * The day's parts, put in our own order below. Not en-GB: it writes September
 * "Sept" and every other month in three letters, so a day in September read
 * "Tue 1 Sept" beside "Sun 15 Nov" and the charts' "Sep".
 */
const DAY_PARTS = new Intl.DateTimeFormat("en-US", {
  timeZone: BAGHDAD,
  weekday: "short",
  day: "numeric",
  month: "short",
  year: "numeric",
});
const TIME = new Intl.DateTimeFormat("en-GB", { timeZone: BAGHDAD, hour: "2-digit", minute: "2-digit", hourCycle: "h23" });

function asDate(value: string | number | Date): Date {
  return value instanceof Date ? value : new Date(value);
}

function dayParts(date: Date): { weekday: string; day: string; month: string; year: string } {
  const parts = { weekday: "", day: "", month: "", year: "" };
  for (const { type, value } of DAY_PARTS.formatToParts(date)) {
    if (type === "weekday" || type === "day" || type === "month" || type === "year") parts[type] = value;
  }
  return parts;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** Iraqi month names, as the merchant app writes them (apps/platform lib/date-fns-iraqi.ts). */
const MONTHS_AR = [
  "كانون الثاني", "شباط", "آذار", "نيسان", "أيار", "حزيران",
  "تموز", "آب", "أيلول", "تشرين الأول", "تشرين الثاني", "كانون الأول",
];
const WEEKDAYS_AR: Record<string, string> = {
  Sun: "الأحد", Mon: "الاثنين", Tue: "الثلاثاء", Wed: "الأربعاء", Thu: "الخميس", Fri: "الجمعة", Sat: "السبت",
};

/**
 * A calendar month, "2026-11", as "Nov 2026", or "Nov" without the year.
 * Three letters for every month, September too, as formatDay writes them.
 */
export function formatMonth(month: string, withYear = true, lang: ConsoleLang = "en"): string {
  const [year, number] = month.split("-");
  const name = (lang === "ar" ? MONTHS_AR : MONTHS)[Number(number) - 1] ?? month;
  return withYear ? `${name} ${year}` : name;
}

/**
 * A Baghdad day key, "2025-11-23", as "23 Nov 2025", or "23 Nov" without the
 * year. The key is already a day, so it is read as written, not as an instant.
 */
export function formatDateKey(key: string, withYear = true, lang: ConsoleLang = "en"): string {
  const [year, month, day] = key.split("-");
  const text = `${Number(day)} ${formatMonth(`${year}-${month}`, false, lang)}`;
  return withYear ? `${text} ${year}` : text;
}

/** "Sun 15 Nov" in Baghdad time; "Wed 9 Apr 2025" when it is not this year. */
export function formatDay(value: string | number | Date, now: Date = new Date(), lang: ConsoleLang = "en"): string {
  const { weekday, day, month, year } = dayParts(asDate(value));
  const text =
    lang === "ar"
      ? `${WEEKDAYS_AR[weekday] ?? weekday} ${day} ${MONTHS_AR[MONTHS.indexOf(month)] ?? month}`
      : `${weekday} ${day} ${month}`;
  return year === dayParts(now).year ? text : `${text} ${year}`;
}

/** The weekday of a Baghdad day key, short: "2025-11-23" is "Sun". */
export function formatWeekday(key: string, lang: ConsoleLang = "en"): string {
  const { weekday } = dayParts(asDate(`${key}T12:00:00+03:00`));
  return lang === "ar" ? (WEEKDAYS_AR[weekday] ?? weekday) : weekday;
}

const WEEKDAY_NAME = new Intl.DateTimeFormat("en-US", { timeZone: BAGHDAD, weekday: "long" });

/** A Baghdad day key's weekday inside a sentence: "Thursday", or "يوم الخميس", which takes the same verb on every day. */
export function dayName(key: string, lang: ConsoleLang = "en"): string {
  return lang === "ar" ? `يوم ${formatWeekday(key, "ar")}` : WEEKDAY_NAME.format(asDate(`${key}T12:00:00+03:00`));
}

/** "14:05" in Baghdad time. */
export function formatTime(value: string | number | Date): string {
  return TIME.format(asDate(value));
}

/** "Sun 15 Nov, 14:05" in Baghdad time. */
export function formatDayTime(value: string | number | Date, now: Date = new Date(), lang: ConsoleLang = "en"): string {
  const date = asDate(value);
  return `${formatDay(date, now, lang)}${lang === "ar" ? "،" : ","} ${TIME.format(date)}`;
}

/** "today" and "tomorrow" on the Baghdad calendar; any other day has no such name. */
function nearDay(date: Date, now: Date, lang: ConsoleLang): string | null {
  const day = dayOf(date);
  const today = dayOf(now);
  if (day === today) return lang === "ar" ? "اليوم" : "today";
  if (day === addDays(today, 1)) return lang === "ar" ? "باجر" : "tomorrow";
  return null;
}

/**
 * A time staff act on, as they say it: "today 18:00", "tomorrow 10:00"; any
 * other day as formatDayTime writes it.
 */
export function formatDueTime(value: string | number | Date, now: Date = new Date(), lang: ConsoleLang = "en"): string {
  const date = asDate(value);
  const near = nearDay(date, now, lang);
  return near ? `${near} ${TIME.format(date)}` : formatDayTime(date, now, lang);
}

/** The last moment for something: "today before 18:00", "Fri 18 Dec before 10:00". */
export function formatDueBefore(value: string | number | Date, now: Date = new Date(), lang: ConsoleLang = "en"): string {
  const date = asDate(value);
  const day = nearDay(date, now, lang) ?? formatDay(date, now, lang);
  return `${day} ${lang === "ar" ? "قبل" : "before"} ${TIME.format(date)}`;
}

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

/**
 * When something happened: "just now", "12 min ago" and "5 h ago" within the
 * last day, then the day ("Sun 15 Nov"). A time still to come is its day too.
 */
export function formatWhen(value: string | number | Date, now: Date = new Date(), lang: ConsoleLang = "en"): string {
  const date = asDate(value);
  const elapsed = now.getTime() - date.getTime();
  if (elapsed <= -MINUTE || elapsed >= 24 * HOUR) return formatDay(date, now, lang);
  const ar = lang === "ar";
  // A few seconds "ahead" is the server's clock, not the future.
  if (elapsed < MINUTE) return ar ? "هسه" : "just now";
  if (elapsed < HOUR) return ar ? `قبل ${countAr(Math.floor(elapsed / MINUTE), MINUTES_AR)}` : `${Math.floor(elapsed / MINUTE)} min ago`;
  return ar ? `قبل ${countAr(Math.floor(elapsed / HOUR), HOURS_AR)}` : `${Math.floor(elapsed / HOUR)} h ago`;
}

const DAY_MS = 24 * HOUR;

/** "12 min ago", "5 h ago", then "2 days ago": how old something is, short at any age, for a tile or a list row. */
export function formatAgo(value: string | number | Date, now: Date = new Date(), lang: ConsoleLang = "en"): string {
  const days = Math.floor((now.getTime() - asDate(value).getTime()) / DAY_MS);
  if (days < 1) return formatWhen(value, now, lang);
  if (lang === "ar") return `قبل ${daysAr(days)}`;
  return days === 1 ? "1 day ago" : `${formatCount(days)} days ago`;
}

/**
 * How long until something: "in 40 min", "in 15 h", "in 3 days"; "ended" once
 * it has passed. Whole units, rounded down, so "in 1 day" never means 47 hours.
 */
export function formatUntil(value: string | number | Date, now: Date = new Date(), lang: ConsoleLang = "en"): string {
  const left = asDate(value).getTime() - now.getTime();
  const ar = lang === "ar";
  if (left <= 0) return ar ? "خلص" : "ended";
  if (left < HOUR) {
    const minutes = Math.max(1, Math.floor(left / MINUTE));
    return ar ? `بعد ${countAr(minutes, MINUTES_AR)}` : `in ${minutes} min`;
  }
  if (left < DAY_MS) return ar ? `بعد ${countAr(Math.floor(left / HOUR), HOURS_AR)}` : `in ${Math.floor(left / HOUR)} h`;
  const days = Math.floor(left / DAY_MS);
  if (ar) return inDaysAr(days);
  return days === 1 ? "in 1 day" : `in ${days} days`;
}

/**
 * How long until a trial or a month ends, as staff read it beside its date:
 * hours or minutes under a day, then days on the Baghdad calendar, as the
 * Trials page counts them (trialClock). A trial ending Fri 06:00 is "in 3
 * days" on Tuesday evening on both screens; whole 24-hour spans said "in 2".
 */
export function formatUntilDay(value: string | number | Date, now: Date = new Date(), lang: ConsoleLang = "en"): string {
  const end = asDate(value);
  if (end.getTime() - now.getTime() < DAY_MS) return formatUntil(end, now, lang);
  const { days } = trialClock(end.toISOString(), now);
  if (lang === "ar") return days === 1 ? "باجر" : inDaysAr(days);
  return days === 1 ? "tomorrow" : `in ${days} days`;
}

/** "بعد يوم"، "بعد يومين"، "بعد 3 أيام"، "بعد 11 يوم": Iraqi counting, no tanween past ten. */
export function inDaysAr(days: number): string {
  return `بعد ${daysAr(days)}`;
}

/** "يوم"، "يومين"، "3 أيام"، "11 يوم". */
export function daysAr(days: number): string {
  return countAr(days, DAYS_AR);
}

export type ArabicCount = { one: string; two: string; few: string };
const DAYS_AR: ArabicCount = { one: "يوم", two: "يومين", few: "أيام" };
const HOURS_AR: ArabicCount = { one: "ساعة", two: "ساعتين", few: "ساعات" };
const MINUTES_AR: ArabicCount = { one: "دقيقة", two: "دقيقتين", few: "دقايق" };

export const SHOPS_AR: ArabicCount = { one: "متجر", two: "متجرين", few: "متاجر" };
export const ORDERS_AR: ArabicCount = { one: "طلب", two: "طلبين", few: "طلبات" };
export const CALLS_AR: ArabicCount = { one: "اتصال", two: "اتصالين", few: "اتصالات" };

/**
 * One "ساعة", two "ساعتين", 3-10 "5 ساعات", 11 and up "12 ساعة" (no tanween),
 * none "0 ساعة". The noun carries one and two by itself, as Iraqis say it.
 */
export function countAr(n: number, word: ArabicCount): string {
  if (n === 1) return word.one;
  if (n === 2) return word.two;
  if (n >= 3 && n <= 10) return `${n} ${word.few}`;
  return `${formatCount(n)} ${word.one}`;
}

/** "دقيقة"، "دقيقتين"، "5 دقايق"، "26 دقيقة": a count of minutes in Iraqi Arabic. */
export function minutesAr(minutes: number): string {
  return countAr(minutes, MINUTES_AR);
}

/** "ساعة"، "ساعتين"، "5 ساعات"، "12 ساعة": a count of hours in Iraqi Arabic. */
export function hoursAr(hours: number): string {
  return countAr(hours, HOURS_AR);
}

/** "25 min", "3 h 10 min", "1 day 3 h": a stretch of time in its two biggest units. */
export function spanWords(minutes: number, lang: ConsoleLang = "en"): string {
  const ar = lang === "ar";
  if (minutes < 60) return ar ? minutesAr(minutes) : `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) {
    const rest = minutes % 60;
    if (rest === 0) return ar ? hoursAr(hours) : `${hours} h`;
    return ar ? `${hoursAr(hours)} و${minutesAr(rest)}` : `${hours} h ${rest} min`;
  }
  const days = Math.floor(hours / 24);
  const rest = hours % 24;
  const dayWords = ar ? daysAr(days) : `${days} ${days === 1 ? "day" : "days"}`;
  if (rest === 0) return dayWords;
  return ar ? `${dayWords} و${hoursAr(rest)}` : `${dayWords} ${rest} h`;
}
