/**
 * How a discount on an order is meant, while it is being edited.
 *
 * The order stores one number (`discount_amount`). The rule says where that
 * number comes from, so it can follow the products: "round the total" and a
 * percent are worked out again when a line is added, removed or re-counted; a
 * fixed amount stays as typed. All amounts are whole IQD.
 */
export type DiscountRule =
    /** A fixed amount; 0 is "no discount". */
    | { kind: "amount"; amount: number }
    /** Take off whatever brings the customer's total down to a round thousand. */
    | { kind: "round" }
    /** A share of the products, rounded to the nearest 250. */
    | { kind: "percent"; percent: number };

export const NO_DISCOUNT: DiscountRule = { kind: "amount", amount: 0 };

/** The one-press amounts. Shops give round discounts: 72 of 73 on live were (60 days to 7 Dec 2026). */
export const DISCOUNT_QUICK_AMOUNTS = [1000, 2000, 5000] as const;

const ROUND_TO = 1000;
const PERCENT_STEP = 250;

const whole = (value: number) => (Number.isFinite(value) ? Math.max(0, Math.round(value)) : 0);

/**
 * The discount that brings `subtotal + delivery` (what the customer pays) down
 * to a round thousand. 0 when it already is one, or when there is nothing to
 * round.
 */
export function roundOffDiscount(subtotal: number, delivery: number): number {
    const products = whole(subtotal);
    const total = products + whole(delivery);
    return Math.min(products, total % ROUND_TO);
}

/** The discount a rule gives on these products, never more than the products cost. */
export function discountForRule(rule: DiscountRule, subtotal: number, delivery: number): number {
    const products = whole(subtotal);
    switch (rule.kind) {
        case "amount":
            return Math.min(products, whole(rule.amount));
        case "round":
            return roundOffDiscount(products, delivery);
        case "percent": {
            const share = Math.min(100, Math.max(0, rule.percent));
            return Math.min(products, Math.round((products * share) / 100 / PERCENT_STEP) * PERCENT_STEP);
        }
    }
}

/**
 * The rule a saved discount most likely came from. A discount that is exactly
 * the round-off is read as "round the total", so it keeps the total round when
 * the products change; anything else is a fixed amount.
 */
export function inferDiscountRule(discount: number, subtotal: number, delivery: number): DiscountRule {
    const amount = whole(discount);
    if (amount > 0 && amount === roundOffDiscount(subtotal, delivery)) return { kind: "round" };
    return { kind: "amount", amount };
}

/** A discount as a share of the products, to one decimal; 0 when there are no products. */
export function discountShare(discount: number, subtotal: number): number {
    const products = whole(subtotal);
    if (products === 0) return 0;
    return Math.round((whole(discount) / products) * 1000) / 10;
}
