// =====================================================================
// The first days of a shop — when Home shows one thing at a time
// =====================================================================
// A new shop's Home was a wall of zeros. Until the shop has had a few real
// orders, Home shows the shop itself, the day's one step and the link; the
// usual Home comes back by itself (Ali's vote, 24 Dec). Test and practice
// orders are not in the counts this reads (get_dashboard_metrics).
// =====================================================================

import { baghdadDayKey } from "@/lib/order-window";

/** From this many real orders on, Home has something to say and is the usual one. */
export const FIRST_DAYS_ORDERS = 3;
/** After this many days Home is the usual one whatever the orders: a shop that sells only at its till has none here. */
export const FIRST_DAYS = 14;
/** With no order by this day (the sign-up day is day 1), Home helps bring the first one. */
export const NO_ORDER_DAY = 3;
/** Where Home helps bring the first order; the trial report points here. */
export const FIRST_CUSTOMER_ID = "first-customer";

const DAY_MS = 24 * 60 * 60 * 1000;

/** Every real order the shop has had, from Home's own numbers over all dates. */
export function realOrders(metrics: { pipeline: readonly { count: number }[] }): number {
    return metrics.pipeline.reduce((sum, stage) => sum + stage.count, 0);
}

/** Which day of the shop today is, by Baghdad's calendar: the sign-up day is 1. */
export function shopDay(createdAt: string, now: number): number {
    const from = Date.parse(baghdadDayKey(Date.parse(createdAt)));
    return Math.round((Date.parse(baghdadDayKey(now)) - from) / DAY_MS) + 1;
}

/** Whether Home should still be the first-days one for this shop: open for business, new, and hardly any orders. */
export function inFirstDays(
    tenant: { status: string; is_demo: boolean; created_at: string },
    orders: number,
    now: number,
): boolean {
    return (tenant.status === "trial" || tenant.status === "active")
        && !tenant.is_demo
        && orders < FIRST_DAYS_ORDERS
        && shopDay(tenant.created_at, now) <= FIRST_DAYS;
}
