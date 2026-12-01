import { doorCashAmounts, type DoorCashFields } from "@/lib/order-money";

/**
 * What Prime's receipt carries when the driver pays the customer. Prime takes
 * no negative amount (it refuses the parcel), so such a parcel goes as 1 IQD
 * and the money to hand over leads the note (primePayNote). Kept apart from
 * shipment-payload.ts, which is server-only, so the Orders page can read it.
 */
export const PRIME_PAY_PLACEHOLDER_IQD = 1;

/**
 * What Prime still has to collect on one parcel: the amount on its receipt,
 * else the cash at the door. A parcel where the driver pays the customer (a
 * refund, or a replacement cheaper than the item it swaps) carries the
 * placeholder, not money to collect, so it counts 0 (Money N-04: the Prime
 * row added 1 IQD for each).
 */
export function primeCollectIqd(receiptAmountIqd: number | null, order: DoorCashFields): number {
    const door = doorCashAmounts(order);
    const paysCustomer = Boolean(order.is_return) || door.pay > 0;
    if (paysCustomer && receiptAmountIqd === PRIME_PAY_PLACEHOLDER_IQD) return 0;
    return receiptAmountIqd ?? door.collect;
}
