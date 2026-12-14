/**
 * The amount of a refund or replacement order that staff may set by hand in
 * the order window, and the bounds the database holds it to
 * (orders_after_sale_amount_guard). All whole IQD.
 *
 * A refund order stores `price` = minus the items refunded and `delivery_fee`
 * = the pickup fee kept, so the customer receives -(price + fee). That payout
 * is the amount: from 0 to what the customer paid for the items coming back,
 * less the fee.
 *
 * A replacement stores `price` = new items − credit for the old ones, so the
 * courier collects price + fee (below zero: hands it to the customer). That is
 * the amount: never handing back more than the credit, never charging more
 * than the new items.
 */

export interface AfterSaleTotals {
    /** What the customer paid for the items coming back. */
    credit: number;
    /** The new items going out at catalogue price; null on orders made before these were recorded. */
    outTotal: number | null;
}

export interface AfterSaleAmountBounds {
    value: number;
    min: number;
    max: number;
    /** The order `price` that gives this amount. */
    priceFor: (amount: number) => number;
}

const whole = (n: unknown) => Math.round(Number(n) || 0);

export function afterSaleAmountBounds(
    order: { is_return?: boolean | null; price?: number | null; delivery_fee?: number | null },
    totals: AfterSaleTotals,
    /** The lines' value, the top of a replacement whose new items were never recorded. */
    itemsValue: number,
): AfterSaleAmountBounds {
    const price = whole(order.price);
    const fee = Math.max(0, whole(order.delivery_fee));
    const credit = Math.max(0, whole(totals.credit));
    if (order.is_return) {
        return {
            value: Math.max(0, -(price + fee)),
            min: 0,
            max: Math.max(0, credit - fee),
            priceFor: (amount) => -(amount + fee),
        };
    }
    const outTotal = totals.outTotal ?? Math.max(0, whole(itemsValue));
    return {
        value: price + fee,
        min: fee - credit,
        max: outTotal + fee,
        priceFor: (amount) => amount - fee,
    };
}
