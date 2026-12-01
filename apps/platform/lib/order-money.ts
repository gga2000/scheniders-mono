/**
 * Single source of truth for order money on the courier side.
 *
 * CANONICAL CONVENTION (verified against live data on 2026-08-22):
 *   `orders.price`        = line-item subtotal with the discount ALREADY applied
 *                           (delivery is NOT included)
 *   `orders.delivery_fee` = delivery, tracked separately
 *   `orders.discount_amount` = record of the discount already deducted from `price`
 *
 * Therefore the amount a courier must collect is `price + delivery_fee`.
 *
 * Why this is written down: the codebase previously held three different
 * readings of `price`. The Prime CSV and Al-Waseet XLSX exports treated it as a
 * grand total and shipped it as the COD amount, so the delivery fee was never
 * collected; the Al-Waseet API subtracted `discount_amount` a second time even
 * though `price` already had it applied. Every courier-facing amount now comes
 * from this one function.
 */

import { giftPaidBySender } from "@scheniders/shared";

type OrderMoneyFields = {
    price?: number | null;
    delivery_fee?: number | null;
    discount_amount?: number | null;
    payment_status?: string | null;
    /** A gift the sender pays for by transfer: the receiver pays nothing. */
    is_gift?: boolean | null;
    payer?: string | null;
};

/** Payment states where the customer has already paid — courier collects nothing. */
export function isPrepaid(paymentStatus?: string | null): boolean {
    return paymentStatus === "prepaid" || paymentStatus === "paid";
}

/**
 * Cash the courier collects on delivery, in whole IQD.
 * Returns 0 for prepaid orders.
 */
export function computeCodAmount(order: OrderMoneyFields): number {
    if (isPrepaid(order.payment_status)) return 0;
    // A gift the sender pays for by transfer: the courier collects nothing
    // from the receiver, paid yet or not (the shop confirms the transfer).
    if (giftPaidBySender(order)) return 0;

    const price = Number(order.price) || 0;
    const deliveryFee = Number(order.delivery_fee) || 0;

    // `price` is already net of the discount — subtracting `discount_amount`
    // here would deduct it twice.
    return Math.max(0, Math.round(price + deliveryFee));
}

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
 * Cash the courier hands TO the customer on a refund order, in whole IQD.
 * A refund order stores `price` = minus the items refunded and
 * `delivery_fee` = the pickup fee the store keeps, so the customer receives
 * `-(price + delivery_fee)`: the same sum computeCodAmount takes, read the
 * other way round.
 */
export function computeRefundPayout(order: OrderMoneyFields): number {
    const price = Number(order.price) || 0;
    const deliveryFee = Number(order.delivery_fee) || 0;
    return Math.max(0, Math.round(-(price + deliveryFee)));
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
 * Cash that changes hands at the door on a replacement, in whole IQD, signed:
 * positive when the courier collects it, negative when the courier hands it
 * to the customer (the new item is cheaper than the credit for the old one).
 * The same `price + delivery_fee` as computeCodAmount, without the clamp.
 */
export function courierAmount(order: OrderMoneyFields): number {
    if (isPrepaid(order.payment_status)) return 0;
    return Math.round((Number(order.price) || 0) + (Number(order.delivery_fee) || 0));
}

/** The order fields the cash at the door depends on. */
export type DoorCashFields = OrderMoneyFields & {
    is_return?: boolean | null;
    is_replacement?: boolean | null;
};

/** Cash at the door, in whole IQD: what the courier collects from the customer and what it pays them. At most one is above 0. */
export interface DoorCashAmounts {
    collect: number;
    pay: number;
}

/**
 * What the courier does with cash at the door, for every path that tells a
 * courier (the label, the Prime and Al-Waseet APIs, the courier files and the
 * export's COD column), so none of them asks for money on a refund.
 *
 * A refund collects nothing and pays the customer computeRefundPayout: the
 * items back less the pickup fee kept, never below 0. computeCodAmount alone
 * read a refund's `price + delivery_fee` as cash to collect: on a refund of
 * 3,000 that keeps a 5,000 fee it asked the courier for 2,000, and on an older
 * refund row with a positive price (44,750 + 5,000) for 49,750, while the
 * label said to pay the customer. A replacement collects the difference, or
 * pays it when the new item is cheaper (courierAmount). Any other order
 * collects its COD amount (0 when prepaid).
 */
export function doorCashAmounts(order: DoorCashFields): DoorCashAmounts {
    if (order.is_return) return { collect: 0, pay: computeRefundPayout(order) };
    if (order.is_replacement) {
        const signed = courierAmount(order);
        return signed >= 0 ? { collect: signed, pay: 0 } : { collect: 0, pay: -signed };
    }
    return { collect: computeCodAmount(order), pay: 0 };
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
