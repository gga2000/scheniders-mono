import { addDaysToDayKey, baghdadDayKey, baghdadDayStart } from "@/lib/order-window";
import { presetRange, weekStartFor } from "@/lib/orders/date-presets";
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
