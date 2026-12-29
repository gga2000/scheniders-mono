import { isTrialOrdersUsed } from "@/lib/billing/trial-orders";
import { isConnectionFailure } from "@/lib/connection";
import { isCreditChanged } from "@/lib/customer-credit";

/**
 * A delivered order that has an exchange or return cannot be moved to
 * rejected, cancelled or no answer: `orders_guard_exchanged_original_status`
 * raises SQLSTATE 23514. The customer paid and kept an item, so the outcome
 * belongs on the exchange or return order. These helpers recognise that
 * refusal so it is shown as a plain answer instead of a retried failure.
 */

/** The write was refused because the row is at a newer version than the caller read. */
export const ORDER_CONFLICT_CODE = "ORDER_CONFLICT";

/** Matches the trigger's own message, so an unrelated check violation is not mistaken for it. */
const EXCHANGED_ORIGINAL_MESSAGE = "has an exchange or return";

export class ExchangedOrderStatusError extends Error {
    constructor() {
        super("This order was delivered and has an exchange or return. Keep it delivered and record the outcome on the exchange or return order.");
        this.name = "ExchangedOrderStatusError";
    }
}

/** Whether a Supabase/PostgREST error is the exchange guard refusing a status change. */
export function isExchangedOriginalStatusViolation(error: unknown): boolean {
    if (typeof error !== "object" || error === null) return false;
    const { code, message } = error as { code?: unknown; message?: unknown };
    return code === "23514" && typeof message === "string" && message.includes(EXCHANGED_ORIGINAL_MESSAGE);
}

/** Whether an error is `orders_refuse_second_refund`: another refund already took these pieces back. */
export function isSecondRefundViolation(error: unknown): boolean {
    if (typeof error !== "object" || error === null) return false;
    const { code, message } = error as { code?: unknown; message?: unknown };
    return code === "23514" && typeof message === "string" && message.includes("already taken back by another refund");
}

/** This person may look at orders but not change them. */
export class LookOnlyError extends Error {
    /** Postgres's own code for a missing right, so a bulk result names it the same way. */
    readonly code = "42501";

    constructor() {
        super("This person may not edit orders.");
        this.name = "LookOnlyError";
    }
}

/**
 * Row security answers a write it refuses with no row at all, exactly like a
 * row somebody else changed first. Only the person's own rights tell the two
 * apart: without them a viewer was told that a colleague had been quicker.
 */
export function readRefusal(error: unknown, mayEdit: () => boolean): unknown {
    return error instanceof Error && error.message === "CONFLICT_DETECTED" && !mayEdit() ? new LookOnlyError() : error;
}

/** What the database says when it refuses a write that would undo another step, and the sentence staff read for it. */
const REFUSALS: readonly (readonly [part: string, key: string])[] = [
    ["is already taken in: undo that first", "orders.status.pieceTakenIn"],
    ["already taken in at the returns desk: undo that first", "orders.status.pieceTakenIn"],
    ["its line stays as it was sold", "orders.edit.lineRefunded"],
    ["its price cannot go below that", "orders.edit.belowRefunded"],
    ["is a real order, not an unfinished checkout", "orders.status.notACart"],
    ["are on another order now", "orders.status.piecesMoved"],
    ["already came back to the shelf", "orders.status.saleCameBack"],
    ["was called off, so its piece is not expected", "orders.status.calledOff"],
];

const messageOf = (error: unknown): string => {
    const message = typeof error === "object" && error !== null ? (error as { message?: unknown }).message : null;
    return typeof message === "string" ? message : "";
};

/**
 * The message staff see for a failed order write, in their language: the
 * exchange guard, a second refund, an ended trial with no orders left, a
 * missing right and a version conflict get their own wording, anything else
 * its own message. One place, so every caller says the same thing.
 */
export function orderWriteErrorMessage(error: unknown, t: (key: string) => string): string {
    if (error instanceof ExchangedOrderStatusError || isExchangedOriginalStatusViolation(error)) {
        return t("orders.status.exchangedOriginal");
    }
    if (isSecondRefundViolation(error)) return t("orders.status.secondRefund");
    if (isTrialOrdersUsed(error)) return t("orders.limit.trial_orders_used");
    if (isCreditChanged(error)) return t("credit.error.changed");
    if (error instanceof LookOnlyError) return t("errorText.notAllowed");
    if (error instanceof Error && error.message === "CONFLICT_DETECTED") return t("orders.error.conflict");
    // No answer: the browser's own words for it are English and say nothing useful.
    if (isConnectionFailure(error)) return t("connection.noAnswer");
    const refusal = REFUSALS.find(([part]) => messageOf(error).includes(part));
    if (refusal) return t(refusal[1]);
    if (error instanceof Error && error.message) return error.message;
    return t("orders.error.updateFailed");
}
