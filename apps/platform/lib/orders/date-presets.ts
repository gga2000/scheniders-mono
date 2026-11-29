/**
 * The orders date picker's quick picks and calendar arithmetic, all on Baghdad
 * day keys ("YYYY-MM-DD"): the days the list, the status chips and the
 * analytics bar count in (lib/order-window.ts). Pure, so the picker, the
 * toolbar label and the tests read the same ranges.
 */
import { addDaysToDayKey } from "@/lib/order-window";

/** Every quick pick, in the order the picker lists them. */
export const DATE_PRESETS = [
    "today", "yesterday", "last3", "thisWeek", "last7", "thisMonth", "lastMonth", "last2Months",
    "lastWeek", "last14", "last30", "last3Months", "thisYear", "pastYear",
] as const;
export type DatePreset = (typeof DATE_PRESETS)[number];

/**
 * The picks the picker always shows; the rest wait under «المزيد». The ones a
 * shop owner reaches for daily, after Shopify's, Stripe's and Google
 * Analytics' lists (Ali, 2026-11-29).
 */
export const MAIN_DATE_PRESETS: readonly DatePreset[] = ["today", "yesterday", "last3", "thisWeek", "last7", "thisMonth", "lastMonth", "last2Months"];

/** The picks under «المزيد». */
export const EXTRA_DATE_PRESETS: readonly DatePreset[] = DATE_PRESETS.filter((preset) => !MAIN_DATE_PRESETS.includes(preset));

/** Inclusive [from, to] day keys. */
export type DayRange = readonly [from: string, to: string];

/** A calendar month; `month` counts from 0 like Date does. */
export type MonthRef = { readonly year: number; readonly month: number };

const DAY_MS = 24 * 60 * 60 * 1000;
const pad = (n: number) => String(n).padStart(2, "0");
const utc = (day: string) => Date.parse(`${day}T00:00:00.000Z`);
const keyOf = (ms: number) => new Date(ms).toISOString().slice(0, 10);

export function isDatePreset(value: string | null | undefined): value is DatePreset {
    return DATE_PRESETS.some((preset) => preset === value);
}

/** The weekday of a day key: 0 is Sunday, 6 Saturday. */
export function weekday(day: string): number {
    return new Date(utc(day)).getUTCDay();
}

/** The day a week starts on: Saturday in Arabic, as the week runs in Iraq; Sunday in English. */
export function weekStartFor(language: "ar" | "en"): number {
    return language === "ar" ? 6 : 0;
}

/** The same date `months` months earlier, or that month's last day when it is shorter (31 Mar back 1 is 28 Feb). */
function monthsBefore(day: string, months: number): string {
    const [y, m, d] = day.split("-").map(Number);
    const lastDay = new Date(Date.UTC(y, m - 1 - months + 1, 0)).getUTCDate();
    return keyOf(Date.UTC(y, m - 1 - months, Math.min(d, lastDay)));
}

/** The days a quick pick covers, counted back from `today`. */
export function presetRange(preset: DatePreset, today: string, weekStart: number): DayRange {
    const weekFrom = addDaysToDayKey(today, -((weekday(today) - weekStart + 7) % 7));
    switch (preset) {
        case "today":
            return [today, today];
        case "yesterday": {
            const day = addDaysToDayKey(today, -1);
            return [day, day];
        }
        case "last3":
            return [addDaysToDayKey(today, -2), today];
        case "thisWeek":
            return [weekFrom, today];
        case "last7":
            return [addDaysToDayKey(today, -6), today];
        case "thisMonth":
            return [`${today.slice(0, 8)}01`, today];
        case "lastMonth": {
            const last = addDaysToDayKey(`${today.slice(0, 8)}01`, -1);
            return [`${last.slice(0, 8)}01`, last];
        }
        case "last2Months":
            return [monthsBefore(today, 2), today];
        case "lastWeek":
            return [addDaysToDayKey(weekFrom, -7), addDaysToDayKey(weekFrom, -1)];
        case "last14":
            return [addDaysToDayKey(today, -13), today];
        case "last30":
            return [addDaysToDayKey(today, -29), today];
        case "last3Months":
            return [monthsBefore(today, 3), today];
        case "thisYear":
            return [`${today.slice(0, 4)}-01-01`, today];
        case "pastYear":
            return [monthsBefore(today, 12), today];
    }
}

/**
 * The quick pick a range is, or null. `preferred` wins when it matches, so a
 * range two picks share (Saturday's «هذا الأسبوع» is also «اليوم») keeps the
 * name the merchant chose.
 */
export function presetFor(range: DayRange, today: string, weekStart: number, preferred?: string | null): DatePreset | null {
    const same = (preset: DatePreset) => {
        const [from, to] = presetRange(preset, today, weekStart);
        return from === range[0] && to === range[1];
    };
    if (isDatePreset(preferred) && same(preferred)) return preferred;
    return DATE_PRESETS.find(same) ?? null;
}

/** How many days a range covers, both ends included. */
export function daySpan(from: string, to: string): number {
    return Math.round((utc(to) - utc(from)) / DAY_MS) + 1;
}

export function monthOf(day: string): MonthRef {
    return { year: Number(day.slice(0, 4)), month: Number(day.slice(5, 7)) - 1 };
}

export function shiftMonth(ref: MonthRef, months: number): MonthRef {
    const at = new Date(Date.UTC(ref.year, ref.month + months, 1));
    return { year: at.getUTCFullYear(), month: at.getUTCMonth() };
}

export function monthStart(ref: MonthRef): string {
    return `${ref.year}-${pad(ref.month + 1)}-01`;
}

export function monthEnd(ref: MonthRef): string {
    return keyOf(Date.UTC(ref.year, ref.month + 1, 0));
}

/** A month's calendar cells, weeks starting on `weekStart`, with null for the blanks before the 1st. */
export function monthCells(ref: MonthRef, weekStart: number): (string | null)[] {
    const first = monthStart(ref);
    const lead = (weekday(first) - weekStart + 7) % 7;
    const days = daySpan(first, monthEnd(ref));
    const cells: (string | null)[] = Array.from({ length: lead }, () => null);
    for (let i = 0; i < days; i++) cells.push(addDaysToDayKey(first, i));
    return cells;
}

/** Orders over a range of days, from a per-day count map. */
export function ordersIn(counts: Readonly<Record<string, number>>, range: DayRange): number {
    let total = 0;
    for (const [day, n] of Object.entries(counts)) {
        if (day >= range[0] && day <= range[1]) total += n;
    }
    return total;
}

/**
 * Days as numbers, day then month, the way shops write them: «23/11», a range
 * «23/11 – 29/11». The year only where it is not this year's: «29/11/2025».
 */
export function formatDayNumbers(range: DayRange, today: string): string {
    const show = (day: string) => {
        const short = `${Number(day.slice(8))}/${Number(day.slice(5, 7))}`;
        return day.slice(0, 4) === today.slice(0, 4) ? short : `${short}/${day.slice(0, 4)}`;
    };
    return range[0] === range[1] ? show(range[0]) : `${show(range[0])} – ${show(range[1])}`;
}
