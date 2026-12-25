import { addDaysToDayKey, baghdadDayStart, toBaghdadDayKey } from "@/lib/order-window";
import type { OrderStatus } from "@/types/order";

/**
 * Orders from before today that still wait for the shop: new, or contacted
 * and not confirmed yet. The page opens on today, so last night's order is out
 * of sight the next morning and nothing said so. The line above the list
 * counts these and opens them (components/orders/waiting-orders-line.tsx).
 */
export const WAITING_STATUSES = ["new", "contacted"] as const satisfies readonly OrderStatus[];

/** The line looks back this far, like the queues beside it. */
export const WAITING_DAYS = 30;

export interface WaitingOrder {
    id: string;
    status: OrderStatus;
    scheduled_date: string | null;
}

/** The days the line covers on `today` (a Baghdad day), as instants: `from` up to, not including, `until`. */
export function waitingBeforeRange(today: string): { from: string; until: string } {
    return {
        from: new Date(baghdadDayStart(addDaysToDayKey(today, -WAITING_DAYS))).toISOString(),
        until: new Date(baghdadDayStart(today)).toISOString(),
    };
}

/** Nobody has answered it yet, nor parked it for `today` (it is in today's list then) or a later day. */
export function stillWaits(order: { status: OrderStatus; scheduled_date?: string | null }, today: string): boolean {
    const parkedFor = toBaghdadDayKey(order.scheduled_date);
    return (WAITING_STATUSES as readonly OrderStatus[]).includes(order.status) && (parkedFor === null || parkedFor < today);
}
