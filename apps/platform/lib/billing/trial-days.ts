import { baghdadDayKey } from "@/lib/order-window";

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Baghdad calendar days from today to the trial's last day: 0 when it ends
 * today, 1 when it ends tomorrow; null when the end is not known. Every
 * trial line counts with this one: the top chip rounded hours up while the
 * banner counted days, so one screen said both "3 days" and "2 days" left.
 */
export function trialDaysLeft(trialEndsAt: string | null, now: number = Date.now()): number | null {
    if (!trialEndsAt) return null;
    const end = Date.parse(trialEndsAt);
    if (Number.isNaN(end)) return null;
    return Math.round((Date.parse(baghdadDayKey(end)) - Date.parse(baghdadDayKey(now))) / DAY_MS);
}
