/**
 * Many-item board, idea 16: an order discount spread over its lines by price,
 * in whole dinars. This is the same sum the database makes when it splits an
 * order (split_order_atomic: the kept part keeps round(discount × kept share))
 * and when it values returned pieces (create_after_sale_order: each line pays
 * round(paid × its share), the last priced line takes what is left), so the windows
 * show the amounts the order will really carry.
 */
interface PricedLine {
    price: number;
    quantity: number;
}

const lineTotal = (line: PricedLine) => Math.max(0, Number(line.price) || 0) * Math.max(0, Number(line.quantity) || 0);

/**
 * `total` spread over the lines by their value, in whole dinars that add up to
 * it. The rounding lands on the last line with a price: a free gift after it
 * would otherwise go below zero. With no priced line the last one takes it all.
 */
export function shareByValue(total: number, values: readonly number[]): number[] {
    const valueTotal = values.reduce((a, b) => a + b, 0);
    const lastPriced = valueTotal > 0 ? values.findLastIndex((v) => v > 0) : values.length - 1;
    const shares = values.map((v, i) => (i === lastPriced || valueTotal <= 0 ? 0 : Math.round((total * v) / valueTotal)));
    if (lastPriced >= 0) shares[lastPriced] = total - shares.reduce((a, b) => a + b, 0);
    return shares;
}

/** What the customer pays for each line after the order's discount; the parts add up to `subtotal − discount`. */
export function linePaidShares(lines: readonly PricedLine[], discount: number): number[] {
    const totals = lines.map(lineTotal);
    const subtotal = totals.reduce((a, b) => a + b, 0);
    const paid = Math.max(0, Math.round(subtotal - Math.max(0, Number(discount) || 0)));
    if (subtotal <= 0) return totals.map(() => 0);
    return shareByValue(paid, totals);
}

/** The discount the kept part of a split keeps, as the database rounds it. */
export function keptDiscount(discount: number, keptTotal: number, allTotal: number): number {
    const d = Number(discount) || 0;
    if (allTotal <= 0) return d;
    // Postgres rounds a half away from zero on both sides.
    return Math.sign(d) * Math.round((Math.abs(d) * keptTotal) / allTotal);
}
