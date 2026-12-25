/**
 * An ended, unpaid trial has a number of orders left, shared by its store and
 * the orders typed in by hand. The database refuses the one after the last
 * (enforce_order_tenant_lifecycle, trg_orders_cart_takes_lock_slot).
 */
const TRIAL_ORDERS_USED_MESSAGE = "its last orders are used";

/** Whether an error, or its text, is that refusal. */
export function isTrialOrdersUsed(error: unknown): boolean {
    const message = typeof error === "object" && error !== null && "message" in error ? error.message : error;
    return typeof message === "string" && message.includes(TRIAL_ORDERS_USED_MESSAGE);
}
