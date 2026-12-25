import { baghdadDayKey } from "@/lib/order-window";

/** The Baghdad day like "10 Nov 2026", in the app's language with Latin digits. */
export function formatBillingDate(iso: string, language: string): string {
    return new Date(iso).toLocaleDateString(language === "ar" ? "ar-IQ-u-nu-latn" : "en-GB", {
        day: "numeric",
        month: "short",
        year: "numeric",
        timeZone: "Asia/Baghdad",
    });
}

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Baghdad calendar days from today to the trial's last day: 0 when it ends
 * today, 1 when it ends tomorrow. Rounding hours up made a trial ending at
 * 18:00 today read "ends tomorrow". Every trial line in the app
 * counts with this.
 */
export function trialCalendarDaysLeft(trialEndsAt: string | null, now: number = Date.now()): number | null {
    if (!trialEndsAt) return null;
    const end = Date.parse(trialEndsAt);
    if (Number.isNaN(end)) return null;
    return Math.round((Date.parse(baghdadDayKey(end)) - Date.parse(baghdadDayKey(now))) / DAY_MS);
}

/** Whether `iso` is already past. */
export function hasPassed(iso: string, now: number = Date.now()): boolean {
    return new Date(iso).getTime() <= now;
}
