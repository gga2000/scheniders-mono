import { hideToday, isHiddenToday, readHiddenDay, subscribeHiddenToday } from "@/lib/hidden-today";

/* The merchant can hide the trial report for the rest of the Baghdad day (Fermi B12 item 2): lib/hidden-today.ts. */

const storageKey = (tenantId: string) => `trial-report-hidden:${tenantId}`;

/** The Baghdad day the report was hidden on in this browser, or null. */
export function readTrialReportHiddenDay(tenantId: string): string | null {
    return readHiddenDay(storageKey(tenantId));
}

/** Whether the report is hidden today, by the day read from this browser. */
export const isTrialReportHiddenToday = isHiddenToday;

/** Hide the report until the next Baghdad day. */
export function hideTrialReportToday(tenantId: string): void {
    hideToday(storageKey(tenantId));
}

/** Calls back when the hidden day changes here or in another tab. */
export const subscribeTrialReportHidden = subscribeHiddenToday;
