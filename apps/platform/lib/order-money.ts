/**
 * Order money as the merchant app shows it: the receipt, the one amount an
 * order is listed with, and whole-dinar inputs.
 *
 * The cash that changes hands at the door, and the canonical reading of
 * `orders.price` it rests on, live in @scheniders/shared (order-money.ts) so
 * the store's own order page tells a shopper the same amount the courier is
 * told. They are re-exported here: import them from this file as before.
 */

import { computeCodAmount, computeRefundPayout, type OrderMoneyFields } from "@scheniders/shared";

export {
    computeCodAmount,
    computeRefundPayout,
    courierAmount,
    doorCashAmounts,
    isPrepaid,
    type DoorCashAmounts,
    type DoorCashFields,
} from "@scheniders/shared";

/** The lines of an order receipt, in whole IQD. */
export interface OrderReceipt {
    /** Line items before the discount: `price + discount_amount`. */
    subtotal: number;
    discount: number;
    delivery: number;
    /** What the order is worth with delivery: `subtotal − discount + delivery` = `price + delivery_fee`. */
    total: number;
    /** What the courier collects at the door (0 when prepaid). */
    collect: number;
}

/**
 * An order's receipt, built from the canonical money fields so it always adds
 * up: Subtotal − Discount + Delivery = Total. The subtotal is derived from
 * `price` (already net of the discount) rather than re-summed from the line
 * items, so the total is the same `price + delivery_fee` the courier collects.
 */
export function orderReceipt(order: OrderMoneyFields): OrderReceipt {
    const price = Number(order.price) || 0;
    const discount = Math.max(0, Number(order.discount_amount) || 0);
    const delivery = Number(order.delivery_fee) || 0;
    return {
        subtotal: Math.round(price + discount),
        discount: Math.round(discount),
        delivery: Math.round(delivery),
        total: Math.round(price + delivery),
        collect: computeCodAmount(order),
    };
}

/**
 * The one amount an order is listed with: on its card, its table row, a search
 * result, a chat header and the report files. It is what the customer pays,
 * the items after the discount plus delivery (`price + delivery_fee`, the
 * receipt's total and the order window's grand total), signed, so a
 * replacement that hands money back reads negative. A refund order lists the
 * cash the courier hands back to the customer, negative.
 *
 * The cards used to list `price` alone and called it the total: 35,000 on an
 * order the courier collects 40,000 on (new-merchant test, 29 Nov 2026).
 */
export function orderListTotal(order: OrderMoneyFields & { is_return?: boolean | null }): number {
    return order.is_return ? -computeRefundPayout(order) : orderReceipt(order).total;
}

/**
 * On a refund whose kept pickup fee is more than the items refunded, what the
 * fee is over them, in whole IQD: the payout is then 0 (computeRefundPayout
 * stops there), and this is the part of the fee the refund could not take off.
 * 0 when the items cover the fee. Display only; it changes no amount.
 *
 * Only a signed refund (price below 0, the items going back) can have its fee
 * over its items. An older refund row that stores its items as a positive
 * price (44,750 with a 5,000 fee) says nothing about the fee against them, so
 * it is 0 here rather than a made-up 49,750.
 */
export function refundFeeOverItems(order: OrderMoneyFields): number {
    const price = Number(order.price) || 0;
    if (price >= 0) return 0;
    const deliveryFee = Number(order.delivery_fee) || 0;
    return Math.max(0, Math.round(price + deliveryFee));
}

/**
 * Round a money input to a whole IQD amount.
 *
 * The dinar has no circulating subunit, so a fractional amount is never a real
 * price — it is a mistyped or pasted value. Rounding at the input boundary keeps
 * fractions out of the database rather than letting them propagate into totals,
 * exports and the courier payload. Non-numeric or negative input becomes 0,
 * matching what the `parseFloat(...) || 0` at these inputs already did.
 */
export function toWholeIqd(value: unknown): number {
    const parsed = typeof value === "number" ? value : Number.parseFloat(String(value ?? ""));
    if (!Number.isFinite(parsed) || parsed <= 0) return 0;
    return Math.round(parsed);
}
