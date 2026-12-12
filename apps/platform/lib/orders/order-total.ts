/**
 * What typing the order's total means. A lower total than the products is a
 * discount (dinars off); a higher one is the products selling for more, so
 * their prices go up. Delivery is never touched.
 */

interface PricedLine {
    price: number;
    quantity: number;
}

// Lines come from a jsonb column, so a price or quantity can arrive as a string.
const num = (value: unknown) => Number(value) || 0;
const lineTotal = (line: PricedLine) => num(line.price) * num(line.quantity);
const productsOf = (lines: readonly PricedLine[]) => lines.reduce((sum, line) => sum + lineTotal(line), 0);

/**
 * The discount that makes the order cost `wanted`: never below nothing (a
 * higher total is a price rise, see linesForTotal) or above the products.
 */
export function discountForTotal(wanted: number, subtotal: number, delivery: number): number {
    return Math.min(subtotal, Math.max(0, Math.round(subtotal + delivery - wanted)));
}

/**
 * The lines with their unit prices raised so the products come to
 * `wantedProducts`. The rise is shared by each line's share of the products;
 * a unit price stays whole, so with only multi-piece lines the result can
 * land up to a few dinars under. Lines are returned as they are when nothing
 * needs to rise.
 */
export function linesForTotal<T extends PricedLine>(lines: readonly T[], wantedProducts: number): T[] {
    const products = productsOf(lines);
    const rise = Math.round(wantedProducts) - products;
    if (rise <= 0 || lines.length === 0) return [...lines];

    // With nothing priced yet, the first line takes it all.
    const shares = products > 0 ? lines.map(lineTotal) : lines.map((_, i) => (i === 0 ? 1 : 0));
    const shareTotal = shares.reduce((a, b) => a + b, 0);
    const qty = lines.map((line) => Math.max(1, num(line.quantity)));
    const perUnit = lines.map((_, i) => Math.floor((rise * shares[i]) / shareTotal / qty[i]));
    let left = rise - perUnit.reduce((sum, up, i) => sum + up * qty[i], 0);

    // What rounding left goes on the biggest single-piece line, else as whole units on the biggest line.
    const order = lines.map((_, i) => i).sort((a, b) => shares[b] - shares[a]);
    const single = order.find((i) => qty[i] === 1);
    if (single !== undefined) {
        perUnit[single] += left;
        left = 0;
    } else {
        const biggest = order[0];
        perUnit[biggest] += Math.floor(left / qty[biggest]);
    }

    return lines.map((line, i) => (perUnit[i] ? { ...line, price: num(line.price) + perUnit[i] } : line));
}
