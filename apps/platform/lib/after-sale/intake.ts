/**
 * Receive-back inbox rules. An after-sale line expected back is overdue when
 * it has waited longer than the store's overdue_days (default 10) since its
 * replacement or refund order was created.
 */

export const DEFAULT_OVERDUE_DAYS = 10;

/** What a person at the desk says came back. */
export type IntakeCondition = "sealed" | "opened_usable" | "damaged" | "missing";

/** The answers that put the piece in the stock, new or open box. */
export const STOCKED_CONDITIONS: readonly IntakeCondition[] = ["sealed", "opened_usable"];

/** receive_after_sale_item keeps where the piece went; this is the answer that sent it there. */
export const DISPOSITION_CONDITION = {
    restock: "sealed",
    open_box: "opened_usable",
    write_off: "damaged",
    not_returned: "missing",
} as const satisfies Record<string, IntakeCondition>;

/** The pieces taken in lately, each with its undo: this many days back (a piece marked missing can turn up weeks later), this many at most. */
export const TAKEN_IN_DAYS = 90;
export const TAKEN_IN_MAX = 200;

const DAY_MS = 24 * 60 * 60 * 1000;

export function daysWaiting(createdAt: string, now: Date): number {
    return Math.max(0, Math.floor((now.getTime() - new Date(createdAt).getTime()) / DAY_MS));
}

export function isOverdue(createdAt: string, now: Date, overdueDays: number): boolean {
    return daysWaiting(createdAt, now) > overdueDays;
}

/** Outcomes that cost the store the item: they flag the customer for future swaps. */
export const LOSS_DISPOSITIONS = ["write_off", "not_returned"] as const;
