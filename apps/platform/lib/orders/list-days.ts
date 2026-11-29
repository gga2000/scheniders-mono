import { z } from "zod";
import type { DayRange } from "./date-presets";

const DAY = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

/**
 * get_orders_list_days()'s answer (migration 20261129190601): the orders the
 * list shows, grouped by the Baghdad day each was placed and the other day it
 * was scheduled for (null when none). A postponed order is on the list of both
 * days, so counts per day cannot simply be added up over a range: these pairs
 * can, once each.
 */
export const OrderListDaysSchema = z.array(z.object({
    placed: DAY,
    scheduled: DAY.nullable(),
    n: z.number().int().positive(),
}));

export type OrderListDays = z.infer<typeof OrderListDaysSchema>;

/** Two answers for windows that overlap (the picker's last year and older months), each pair once. */
export function mergeListDays(...answers: ReadonlyArray<OrderListDays | undefined>): OrderListDays {
    const byPair = new Map<string, OrderListDays[number]>();
    for (const answer of answers) {
        // A pair counts every order with those two days, so both windows that
        // hold it answer the same number for it.
        for (const pair of answer ?? []) byPair.set(`${pair.placed}|${pair.scheduled ?? ""}`, pair);
    }
    return [...byPair.values()];
}

/** The orders the list shows on each day: placed that day or scheduled for it. */
export function listDayCounts(days: OrderListDays): Record<string, number> {
    const counts: Record<string, number> = {};
    for (const { placed, scheduled, n } of days) {
        counts[placed] = (counts[placed] ?? 0) + n;
        if (scheduled) counts[scheduled] = (counts[scheduled] ?? 0) + n;
    }
    return counts;
}

/** The orders the list shows for a range of days: placed in it or scheduled for a day of it, each once. */
export function listOrdersIn(days: OrderListDays, range: DayRange): number {
    const inRange = (day: string | null) => day !== null && day >= range[0] && day <= range[1];
    let total = 0;
    for (const { placed, scheduled, n } of days) {
        if (inRange(placed) || inRange(scheduled)) total += n;
    }
    return total;
}
