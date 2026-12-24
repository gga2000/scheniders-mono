interface PaidOrder {
    price?: number | null;
    items?: readonly { price: number; quantity: number }[] | null;
}

/**
 * What the customer paid for each line of an order, in line order: the order's
 * price shared by each line's part of the products, so a discount (or a price
 * agreed at the door) lands on the products it was given on. The same rule as
 * get_product_sales and finance_summary_core. Lines with no value share nothing.
 */
export function lineRevenues(order: PaidOrder): number[] {
    const values = (order.items ?? []).map((line) => (Number(line.price) || 0) * (Number(line.quantity) || 0));
    const products = values.reduce((sum, value) => sum + value, 0);
    if (products <= 0) return values.map(() => 0);
    const paid = Number(order.price) || 0;
    return values.map((value) => (paid * value) / products);
}
