/**
 * The quiet delivery line under an order's listed total (lib/order-money
 * orderListTotal): the total includes delivery, and this line says how much of
 * it is delivery, so «40,000» reads as 35,000 of items plus 5,000 of delivery
 * at a glance.
 *
 * A delivery order without a fee says «توصيل مجاني» only in a shop that
 * normally charges delivery, where a missing fee is the exception worth seeing
 * (often a fee left off by hand). In a shop whose prices include delivery the
 * same line would sit on every card and say nothing.
 */

/** What the line says: the fee, or that this order carries none. */
export type DeliveryNote = { kind: "fee"; amount: number } | { kind: "free" };

type DeliveryNoteOrder = {
    delivery_fee?: number | null;
    is_return?: boolean | null;
    is_shop_order?: boolean | null;
    source?: string | null;
};

/**
 * The delivery line for an order, or null when it has none to show: refund
 * orders (their card says what goes back to the customer) and shop orders
 * (nothing is delivered).
 */
export function deliveryNote(order: DeliveryNoteOrder, shopChargesDelivery: boolean): DeliveryNote | null {
    if (order.is_return || order.is_shop_order || order.source === "shop") return null;
    const fee = Math.round(Number(order.delivery_fee) || 0);
    if (fee > 0) return { kind: "fee", amount: fee };
    return shopChargesDelivery ? { kind: "free" } : null;
}

/** How many of a shop's latest delivery orders tell whether it charges delivery. */
export const DELIVERY_HABIT_SAMPLE = 50;

/**
 * Whether a shop normally charges delivery on top of the items: at least half
 * of its latest delivery orders carry a fee. A shop with no orders yet does
 * not, so its first orders show no «توصيل مجاني» line.
 */
export function chargesDeliveryNormally(fees: readonly (number | string | null | undefined)[]): boolean {
    if (fees.length === 0) return false;
    const charged = fees.filter((fee) => (Number(fee) || 0) > 0).length;
    return charged * 2 >= fees.length;
}
