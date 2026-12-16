import type { OrderItem } from "@/types/order";

// =============================================
// MOVE ONE PIECE BETWEEN THE KEPT AND RETURNED LISTS (split dialog)
//
// Lines used to be matched by name + SKU. Sizes of one product share both, so
// moving «تيشيرت L» could move the M line instead, and the return order would
// hold the wrong size. A line is now the same line only when the product, the
// size, the pile (new or open box), the price and the name all match.
// =============================================

export function splitLineId(line: Pick<OrderItem, "name" | "price"> & Partial<Pick<OrderItem, "product_id" | "variant_id" | "sku" | "is_open_box">>): string {
    return JSON.stringify([line.product_id ?? null, line.variant_id ?? null, line.sku ?? null, Boolean(line.is_open_box), line.price, line.name]);
}

/** One piece of `piece` leaves `from` and joins `to`; both lists come back new. */
export function moveOnePiece(from: readonly OrderItem[], to: readonly OrderItem[], piece: OrderItem): { from: OrderItem[]; to: OrderItem[] } {
    const id = splitLineId(piece);
    const at = from.findIndex((line) => splitLineId(line) === id);
    if (at < 0) return { from: [...from], to: [...to] };
    const source = from[at];
    const nextFrom = source.quantity > 1
        ? from.map((line, i) => (i === at ? { ...line, quantity: line.quantity - 1 } : line))
        : from.filter((_, i) => i !== at);
    const joins = to.findIndex((line) => splitLineId(line) === id);
    const nextTo = joins >= 0
        ? to.map((line, i) => (i === joins ? { ...line, quantity: line.quantity + 1 } : line))
        : [...to, { ...source, quantity: 1 }];
    return { from: nextFrom, to: nextTo };
}
