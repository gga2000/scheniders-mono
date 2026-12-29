/**
 * Single source of truth for the cash that changes hands at the door.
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
 * from these functions, and so does the amount the shopper's own order page
 * tells them to pay: the merchant app and the store read one rule.
 */

import { giftPaidBySender } from "./gift";

export type OrderMoneyFields = {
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

/** Which way the cash goes at the door, without the amount. */
export type DoorCash = "collect" | "pay" | "none";

/** For a reader who may know what to expect at the door but not the sum: the
 *  tracking page, which a phone number alone opens. */
export function doorCash(order: DoorCashFields): DoorCash {
  const { collect, pay } = doorCashAmounts(order);
  if (collect > 0) return "collect";
  return pay > 0 ? "pay" : "none";
}
