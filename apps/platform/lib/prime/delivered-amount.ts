import { doorCashAmounts, type DoorCashFields } from "@/lib/order-money";
import { PRIME_PAY_PLACEHOLDER_IQD } from "@/lib/prime/pay-placeholder";

/** Prime handed the parcel over, but not as a plain delivery: in part, or at another price. */
const DELIVERED_OTHERWISE: ReadonlySet<string> = new Set(["PART_DELIVERED", "DELIVERED_CHANGE_PRICE"]);

export function primeDeliveredOtherwise(status: string | null | undefined): boolean {
    return status != null && DELIVERED_OTHERWISE.has(status);
}

/**
 * The money Prime reports for a parcel is the money our order says changes
 * hands. Where the driver pays the customer, Prime reports the payout as a
 * negative amount, or still carries the 1 IQD placeholder it was sent with.
 */
export function primeAmountAgrees(amount: number | null | undefined, order: DoorCashFields): boolean {
    if (typeof amount !== "number") return false;
    const door = doorCashAmounts(order);
    if (door.pay > 0) return amount === -door.pay || amount === PRIME_PAY_PLACEHOLDER_IQD;
    return amount === door.collect;
}

/**
 * Whether a "part delivered" or "delivered at another price" is really the
 * order done as we asked, so nobody has to look at it:
 *  - A refund or replacement trip hands something over and brings something
 *    back. Prime closes every one of them as PART_DELIVERED, never DELIVERED.
 *  - A new price that is the order's price now was already agreed with the store.
 * The money must agree in both. A sale delivered in part always needs a
 * person: which pieces came back is not something Prime tells us.
 */
export function primeDeliveredAsAsked(status: string | null | undefined, amount: number | null | undefined, order: DoorCashFields): boolean {
    if (status === "PART_DELIVERED") return Boolean(order.is_return || order.is_replacement) && primeAmountAgrees(amount, order);
    return status === "DELIVERED_CHANGE_PRICE" && primeAmountAgrees(amount, order);
}
