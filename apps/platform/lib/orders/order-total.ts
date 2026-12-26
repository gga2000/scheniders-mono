/**
 * What typing the order's total means. A lower total than the products is a
 * discount (dinars off); a higher one is the products selling for more, so
 * their prices go up. Delivery is never touched.
 */

import { giftPaidBySender } from "@scheniders/shared";
import { doorCashAmounts, isPrepaid, type DoorCashFields } from "@/lib/order-money";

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

/** The lines and the discount that make the order cost `wanted` with its delivery (see the head of this file). */
export function splitAgreedTotal<T extends PricedLine>(lines: T[], wanted: number, delivery: number): { items: T[]; discount: number } {
    const products = productsOf(lines);
    return wanted - delivery > products
        ? { items: linesForTotal(lines, wanted - delivery), discount: 0 }
        : { items: lines, discount: discountForTotal(wanted, products, delivery) };
}

/**
 * What an order's saved price takes off its products: the discount its lines
 * must keep when they are edited or split. It is read from the price, not from
 * `discount_amount`, because a price the courier changed at the door may have
 * been saved without its discount (audit OR-8). 0 when the price is above the
 * products; the recorded discount when the order has no priced lines.
 */
export function orderDiscount(order: { items?: readonly PricedLine[] | null; price?: number | null; discount_amount?: number | null }): number {
    const products = productsOf(order.items ?? []);
    if (products <= 0 || order.price === null || order.price === undefined) return Math.max(0, num(order.discount_amount));
    return Math.max(0, offTheLines(order));
}

/** The products less the order's price: its discount, or below zero what it sold for above its lines (as split_order_atomic shares it). */
export function offTheLines(order: { items?: readonly PricedLine[] | null; price?: number | null; discount_amount?: number | null }): number {
    if (order.price === null || order.price === undefined) return Math.max(0, num(order.discount_amount));
    return Math.round(productsOf(order.items ?? []) - num(order.price));
}

/**
 * The money fields for a sale whose price becomes `price` with the same lines:
 * the difference to the products is recorded as the discount, so the next line
 * edit or split keeps the new price. A price above the products raises the
 * lines instead. A refund's or a replacement's price is not its lines' value,
 * so only its price moves.
 */
export function pricePatch<T extends PricedLine>(
    order: { items?: readonly T[] | null; discount_amount?: number | null; is_return?: boolean | null; is_replacement?: boolean | null },
    price: number,
): { price: number; discount_amount?: number; items?: T[] } {
    if (order.is_return || order.is_replacement) return { price };
    const items = order.items ?? [];
    return {
        price,
        discount_amount: orderDiscount({ ...order, price }),
        ...(items.length > 0 && price > productsOf(items) ? { items: linesForTotal(items, price) } : {}),
    };
}

/**
 * The money fields when the courier really collected `collected` at the door:
 * the order's price is that less its delivery fee. Null when the order's price
 * is not what a courier collects (already paid, a gift its sender pays for, a
 * refund, or a swap that pays the customer) or the cash does not cover the fee.
 */
export function doorPricePatch<T extends PricedLine>(
    order: DoorCashFields & Parameters<typeof pricePatch<T>>[0],
    collected: number,
): ReturnType<typeof pricePatch<T>> | null {
    if (order.is_return || isPrepaid(order.payment_status) || giftPaidBySender(order) || doorCashAmounts(order).pay > 0) return null;
    const price = Math.round(collected) - Math.round(num(order.delivery_fee));
    return price < 0 ? null : pricePatch(order, price);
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
