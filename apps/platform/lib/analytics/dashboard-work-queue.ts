import { z } from "zod";

/**
 * The work-queue counters of the phone's Home: how many orders wait in each
 * actionable status right now, across the whole book.
 *
 * They were counted from the orders list (ORD-2), which is a window, so "12
 * rejected" could mean 12 of 546. They now come from `get_orders_aggregates`, the
 * same server count the /orders status chips show — so a card and the chip it
 * links to always agree. `confirmed` there includes `return_pending`, exactly as
 * the Confirmed chip does.
 *
 * Parsed rather than read with `?? 0`: a missing key is contract drift, and a
 * silent 0 on a work queue reads as "nothing to do".
 */
const statusCountsSchema = z.object({
    new: z.number(),
    contacted: z.number(),
    confirmed: z.number(),
    rejected: z.number(),
});

export interface WorkQueueCounts {
    newOrders: number;
    contactedOrders: number;
    confirmedOrders: number;
    rejectedOrders: number;
}

export function workQueueFromStatusCounts(statusCounts: unknown): WorkQueueCounts {
    const c = statusCountsSchema.parse(statusCounts);
    return {
        newOrders: c.new,
        contactedOrders: c.contacted,
        confirmedOrders: c.confirmed,
        rejectedOrders: c.rejected,
    };
}

/** The orders waiting to be called and to be packed. */
export type WaitingOrders = Omit<WorkQueueCounts, "rejectedOrders">;

/**
 * The computer Home's two work queues, from the order path of its own numbers
 * (get_dashboard_metrics over all dates). Same rule as the status chips, except
 * that practice and test orders are left out: a new shop's guide makes them, and
 * they are nobody's work. A missing stage is contract drift, so it throws.
 */
export function workQueueFromPipeline(pipeline: readonly { status: string; count: number }[]): WaitingOrders {
    const waiting = (status: string): number => {
        const stage = pipeline.find((s) => s.status === status);
        if (!stage) throw new Error(`Dashboard pipeline has no ${status} stage`);
        return stage.count;
    };
    return { newOrders: waiting("new"), contactedOrders: waiting("contacted"), confirmedOrders: waiting("confirmed") };
}
