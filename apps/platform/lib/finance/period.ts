import { z } from "zod";
import { addDaysToDayKey, baghdadDayKey, baghdadDayStart } from "@/lib/order-window";
import type { DayRange } from "@/lib/finance/summary-read";

export type Granularity = "day" | "week" | "month" | "quarter" | "year";
export type PresetKey = "today" | "yesterday" | "last7" | "last30" | "mtd" | "ytd" | "custom";

export interface FinancePeriod {
    start: Date;
    end: Date;
    preset: PresetKey;
    compareMode: "previous" | "yoy" | "none";
}

/**
 * Every boundary below is a Baghdad calendar day, not the viewer's local day:
 * the merchant's "today" is Baghdad's wherever the browser is, and a custom
 * range typed as a date means those Baghdad days. (Local-time maths put the
 * range a day off for any browser outside UTC+3.)
 */
const dayStart = (day: string): Date => new Date(baghdadDayStart(day));
const dayEnd = (day: string): Date => new Date(baghdadDayStart(addDaysToDayKey(day, 1)) - 1);

/** The same Baghdad calendar day one year earlier (29 Feb falls back to 28 Feb). */
function sameDayLastYear(day: string): string {
    const [y, m, d] = day.split("-").map(Number);
    const lastYear = y - 1;
    const leapDayMissing = m === 2 && d === 29 && new Date(Date.UTC(lastYear, 1, 29)).getUTCMonth() !== 1;
    return `${String(lastYear).padStart(4, "0")}-${String(m).padStart(2, "0")}-${String(leapDayMissing ? 28 : d).padStart(2, "0")}`;
}

export function dayRange(startDay: string, endDay: string): { start: Date; end: Date } {
    return { start: dayStart(startDay), end: dayEnd(endDay) };
}

export function presetRange(preset: PresetKey): { start: Date; end: Date } {
    const today = baghdadDayKey();
    switch (preset) {
        case "today":
            return dayRange(today, today);
        case "yesterday": {
            const y = addDaysToDayKey(today, -1);
            return dayRange(y, y);
        }
        case "last7":
            return dayRange(addDaysToDayKey(today, -6), today);
        case "mtd":
            return dayRange(`${today.slice(0, 7)}-01`, today);
        case "ytd":
            return dayRange(`${today.slice(0, 4)}-01-01`, today);
        case "last30":
        default:
            return dayRange(addDaysToDayKey(today, -29), today);
    }
}

/**
 * The merchant's last period choice, kept per browser and shared by Finances
 * and Reports, so a period picked on one is the period of the other (Ali, 24
 * Dec). `range` holds days no preset of Finances names (a custom range, or
 * Reports' «last month»); it counts only on the Baghdad day it was picked,
 * because its dates would be stale the next day. After that the last preset is
 * back.
 */
export const FINANCE_PERIOD_STORAGE_KEY = "finance.period.v1";
/** The longest period get_finance_summary answers for. Reports has no such limit, so a longer pick there stays there. */
const MAX_STORED_DAYS = 731;
const DayKeySchema = z.iso.date();
const StoredPeriodSchema = z.object({
    preset: z.enum(["today", "yesterday", "last7", "last30", "mtd", "ytd"]),
    compareMode: z.enum(["previous", "yoy", "none"]),
    range: z.object({
        from: DayKeySchema,
        to: DayKeySchema,
        /** The Baghdad day it was picked on. */
        on: DayKeySchema,
        /** The Reports picker's name for these days («lastMonth»), if it has one. */
        name: z.string().max(30).nullable(),
    }).refine((r) => r.from <= r.to && baghdadDayStart(r.to) - baghdadDayStart(r.from) <= MAX_STORED_DAYS * 86_400_000).optional().catch(undefined),
});
export type StoredPeriod = z.infer<typeof StoredPeriodSchema>;

/** The stored choice from its text, as this browser keeps it and the first-load read sends it. An unreadable one only costs the choice. */
export function parseStoredPeriod(raw: string | null | undefined): StoredPeriod | null {
    if (!raw) return null;
    try {
        const parsed = StoredPeriodSchema.safeParse(JSON.parse(raw));
        return parsed.success ? parsed.data : null;
    } catch {
        // Not JSON.
        return null;
    }
}

/** The stored days, while they are still of today. */
export function storedRangeOf(stored: StoredPeriod | null, today: string = baghdadDayKey()): StoredPeriod["range"] {
    return stored?.range?.on === today ? stored.range : undefined;
}

/** The period this choice opens on: today's stored days, the stored preset, or `initial`, and the stored comparison, or the period before. */
export function openingPeriod(stored: StoredPeriod | null, initial: PresetKey): FinancePeriod {
    const compareMode = stored?.compareMode ?? "previous";
    const days = storedRangeOf(stored);
    if (days) return { ...dayRange(days.from, days.to), preset: "custom", compareMode };
    const preset = stored?.preset ?? initial;
    const range = presetRange(preset);
    return { start: range.start, end: range.end, preset, compareMode };
}

/** The days compared with `period`, or null when it is compared with nothing. */
export function compareRangeOf(period: FinancePeriod): { start: Date; end: Date } | null {
    if (period.compareMode === "none") return null;
    const startDay = baghdadDayKey(period.start);
    const endDay = baghdadDayKey(period.end);
    if (period.compareMode === "yoy") {
        return dayRange(sameDayLastYear(startDay), sameDayLastYear(endDay));
    }
    // The previous period: as many whole days, ending the day before this one starts.
    const days = Math.round((baghdadDayStart(endDay) - baghdadDayStart(startDay)) / 86_400_000) + 1;
    const prevEnd = addDaysToDayKey(startDay, -1);
    return dayRange(addDaysToDayKey(prevEnd, -(days - 1)), prevEnd);
}

/**
 * The two summaries Finances asks for when it opens on this stored choice:
 * the period's days and its comparison's (what the page hands to
 * useFinanceSummary). The server's first-load read (lib/boot) reads the same.
 */
export function openingSummaryDays(stored: StoredPeriod | null, initial: PresetKey): { current: DayRange; compare: DayRange | null } {
    const period = openingPeriod(stored, initial);
    const compare = compareRangeOf(period);
    return {
        current: { startDate: baghdadDayKey(period.start), endDate: baghdadDayKey(period.end) },
        compare: compare ? { startDate: baghdadDayKey(compare.start), endDate: baghdadDayKey(compare.end) } : null,
    };
}

/**
 * The first day Start's finances open (finance.profit, Ali's plan map
 * 2026-12-10: "this month only"): the 1st of this Baghdad month, or 7 days
 * back when the month is younger than a week, so the last 7 days always open.
 */
export function startPlanOldestDay(today: string = baghdadDayKey()): string {
    const monthStart = `${today.slice(0, 7)}-01`;
    const weekStart = addDaysToDayKey(today, -6);
    return weekStart < monthStart ? weekStart : monthStart;
}

/** The period Start sees: the one picked when it fits the window, else this month, never compared. */
export function startPlanPeriod(period: FinancePeriod, oldestDay: string): FinancePeriod {
    const fits = baghdadDayKey(period.start) >= oldestDay;
    const base: FinancePeriod = fits ? period : { ...period, preset: "mtd", ...presetRange("mtd") };
    return base.compareMode === "none" ? base : { ...base, compareMode: "none" };
}
