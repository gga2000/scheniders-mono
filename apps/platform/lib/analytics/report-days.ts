import { addDaysToDayKey, baghdadDayKey, baghdadDayStart } from "@/lib/order-window";
import { isDatePreset, presetRange, weekStartFor, type DatePreset } from "@/lib/orders/date-presets";
import { storedRangeOf, type StoredPeriod } from "@/lib/finance/period";
import type { ReportRange } from "@/lib/analytics/report-order-facts";

/** The report opens on the last 30 days, or the last 7 on a plan without older history (analytics.history). */
export type ReportOpeningPreset = "last30" | "last7";

export function openingReportPreset(historyAllowed: boolean): ReportOpeningPreset {
    return historyAllowed ? "last30" : "last7";
}

export function reportPresetDays(preset: ReportOpeningPreset, language: "ar" | "en", now = Date.now()) {
    const [from, to] = presetRange(preset, baghdadDayKey(now), weekStartFor(language));
    return { from, to, preset };
}

/** The report's days as instants: from the first Baghdad midnight to the last millisecond of the last day. */
export function reportRangeOf(days: { from: string; to: string }): ReportRange {
    return {
        from: new Date(baghdadDayStart(days.from)),
        to: new Date(baghdadDayStart(addDaysToDayKey(days.to, 1)) - 1),
    };
}

/** The report's days as the Orders picker speaks them: Baghdad day keys and the pick that named them. */
export interface ReportDays {
    from: string;
    to: string;
    preset: string | null;
}

/** The picks Finances has too, under its own names. */
const FINANCE_NAMES: Readonly<Partial<Record<DatePreset, StoredPeriod["preset"]>>> = {
    today: "today",
    yesterday: "yesterday",
    last7: "last7",
    last30: "last30",
    thisMonth: "mtd",
    thisYear: "ytd",
};

/** The period picked last on Finances or Reports as this page's days, or null when none was. */
export function reportDaysFromStored(stored: StoredPeriod | null, language: "ar" | "en", now = Date.now()): ReportDays | null {
    if (!stored) return null;
    const today = baghdadDayKey(now);
    const range = storedRangeOf(stored, today);
    if (range) return { from: range.from, to: range.to, preset: range.name };
    const preset = (Object.keys(FINANCE_NAMES) as DatePreset[]).find((name) => FINANCE_NAMES[name] === stored.preset);
    if (!preset) return null;
    const [from, to] = presetRange(preset, today, weekStartFor(language));
    return { from, to, preset };
}

/**
 * The days the report opens on: the period picked last, here or on Finances,
 * else the plan's own. One that reaches past the history a plan opens is left
 * out, so the page never opens on a lock the merchant did not ask for.
 */
export function openingReportDays(stored: StoredPeriod | null, historyAllowed: boolean, language: "ar" | "en", now = Date.now()): ReportDays {
    const shared = reportDaysFromStored(stored, language, now);
    const oldestDay = historyAllowed ? null : addDaysToDayKey(baghdadDayKey(now), -6);
    if (shared && (oldestDay === null || shared.from >= oldestDay)) return shared;
    return reportPresetDays(openingReportPreset(historyAllowed), language, now);
}

/** A pick on Reports, as both pages keep it. The comparison picked on Finances stays. */
export function storedFromReportDays(days: ReportDays, before: StoredPeriod | null, now = Date.now()): StoredPeriod {
    const compareMode = before?.compareMode ?? "previous";
    const shared = isDatePreset(days.preset) ? FINANCE_NAMES[days.preset] : undefined;
    if (shared) return { preset: shared, compareMode };
    return { preset: before?.preset ?? "last30", compareMode, range: { from: days.from, to: days.to, on: baghdadDayKey(now), name: days.preset } };
}
