import type { Order } from "@/types/order";
import { SETTLED_STATUSES, getScheduledState } from "@/lib/order-format-utils";

/**
 * Guards for actions that mean "act on everything matching my filter".
 *
 * Shipping with nothing selected acts on the context's list and needs the whole
 * book: over a date window it would hand a courier whichever orders happened to
 * load. "Select all N orders" ticks the rows on screen, so it needs only those
 * to be loaded whole for the filters that are on, or it would tick fewer than
 * the merchant expects.
 */

/**
 * Whether "ship everything visible" is a truthful offer.
 *
 * With an explicit selection the merchant has named the orders, so it is always
 * allowed. Without one, it is only allowed when the loaded list is the complete
 * filtered set.
 */
export function canShipWithoutSelection(args: {
    selectedCount: number;
    ordersAreComplete: boolean;
}): boolean {
    if (args.selectedCount > 0) return true;
    return args.ordersAreComplete;
}

/** How many orders the "select all" tick takes at first; the bulk bar offers the rest. */
export const PAGE_SELECT_LIMIT = 50;

/**
 * Whether to offer "Select all N orders". Hidden while the list is still
 * loading, because N would count the loaded part rather than the filter.
 */
export function canOfferSelectAll(args: {
    selectedCount: number;
    loadedCount: number;
    pageSelectLimit: number;
    /** Every order of the filters on screen, their dates included, is loaded. */
    listIsComplete: boolean;
}): boolean {
    return (
        args.listIsComplete &&
        args.selectedCount < args.loadedCount &&
        args.loadedCount > args.pageSelectLimit
    );
}

/**
 * Split orders headed for a courier into those that may go today and those
 * scheduled for a later day.
 *
 * An order postponed to Thursday is not Monday's shipment, but nothing stopped
 * a bulk export or a bulk "In Transit" from sweeping it up with the rest of
 * the Confirmed tab — and once it is with the courier the postponement is
 * gone. Callers exclude the later ones unless the merchant explicitly opts
 * them in. An order whose scheduled day has arrived is shippable.
 */
export function partitionByShipDay<T extends { scheduled_date?: string | null }>(
    orders: readonly T[],
    now: number = Date.now(),
): { shippable: T[]; scheduledLater: T[] } {
    const shippable: T[] = [];
    const scheduledLater: T[] = [];
    for (const order of orders) {
        if (getScheduledState(order.scheduled_date, now) === "future") scheduledLater.push(order);
        else shippable.push(order);
    }
    return { shippable, scheduledLater };
}

/**
 * Split a selection headed for a bulk reschedule into orders that can still be
 * moved to another day and orders that cannot.
 *
 * A postponement only means something while the order is still ours to handle.
 * Finished orders (completed, delivered, rejected, cancelled, refunded) have no
 * queue left, and an order already with the courier cannot be held back, so
 * writing a future date on either would be noise at best and a lie on the
 * orders list at worst. They are skipped and counted, never silently changed.
 */
export function partitionForReschedule<T extends { status: Order["status"] }>(
    orders: readonly T[],
): { reschedulable: T[]; skipped: T[] } {
    const reschedulable: T[] = [];
    const skipped: T[] = [];
    for (const order of orders) {
        if (SETTLED_STATUSES.has(order.status) || order.status === "in_transit") skipped.push(order);
        else reschedulable.push(order);
    }
    return { reschedulable, skipped };
}

/** The status of each of these orders, as the list holds them now. */
export function statusesOf<S extends string>(
    orders: readonly { id: string; status: S }[],
    ids: Iterable<string>,
): Map<string, S> {
    const wanted = new Set(ids);
    return new Map(orders.filter((o) => wanted.has(o.id)).map((o) => [o.id, o.status]));
}

/** Of these orders, those whose status is no longer the one the merchant saw. */
export function changedSince<T extends { id: string; status: string }>(
    orders: readonly T[],
    ids: Iterable<string>,
    seenAs: ReadonlyMap<string, string>,
): T[] {
    const wanted = new Set(ids);
    return orders.filter((o) => wanted.has(o.id) && seenAs.has(o.id) && seenAs.get(o.id) !== o.status);
}
