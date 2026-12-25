import type { Locale } from "@/lib/i18n";

const tag = (language: Locale): string => (language === "ar" ? "ar-IQ-u-nu-latn" : "en-GB");
const write = (language: Locale, day: string, options: Intl.DateTimeFormatOptions): string =>
    new Date(`${day}T00:00:00Z`).toLocaleDateString(tag(language), { ...options, timeZone: "UTC" });

/** A day by its name and date: «الأحد، 6 كانون الأول». The year only where it is not this one's. */
export function dayWords(language: Locale, day: string, today: string): string {
    return write(language, day, { weekday: "long", day: "numeric", month: "long", ...yearOf(day, today) });
}

/** A date alone: «6 كانون الأول». */
export function dateWords(language: Locale, day: string, today: string): string {
    return write(language, day, { day: "numeric", month: "long", ...yearOf(day, today) });
}

/** A day among others of its month: «الأحد 6». */
export function dayNameWords(language: Locale, day: string): string {
    return `${write(language, day, { weekday: "long" })} ${Number(day.slice(8))}`;
}

export function monthWords(language: Locale, day: string, today: string): string {
    return write(language, day, { month: "long", ...yearOf(day, today) });
}

const yearOf = (day: string, today: string): Intl.DateTimeFormatOptions => (day.slice(0, 4) === today.slice(0, 4) ? {} : { year: "numeric" });

/** Dictionary keys of the weekdays, from Saturday. */
export const WEEKDAY_KEYS = ["Sat", "Sun", "Mon", "Tue", "Wed", "Thu", "Fri"].map((d) => `dashboard.day.long.${d}`);
