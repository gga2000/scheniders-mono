/**
 * «آخر سعر»: the lowest price staff may give on a product when a customer
 * bargains (product_floor_prices). It tells and never blocks: the order
 * windows show it beside each line, and say how far the order's discount may
 * still go.
 */
interface FloorLine {
    price: number;
    quantity: number;
    product_id?: string;
    variant_id?: string;
    gift_wrap?: boolean;
    gift_wrap_price?: number;
}

interface FloorProduct {
    price: number;
    variants?: readonly { id: string; price?: number | null }[] | null;
}

/**
 * The lowest price of one piece of this line, or null when the merchant set
 * none. The floor is set on the product's own price; a size with another price
 * may go down by the same amount. A wrapped piece keeps its wrap on top.
 */
export function lineFloor(line: FloorLine, floor: number | undefined, product: FloorProduct | undefined): number | null {
    if (!floor || !product) return null;
    const own = Number(product.price) || 0;
    const size = line.variant_id ? Number(product.variants?.find((v) => v.id === line.variant_id)?.price) || own : own;
    const lowest = size - Math.max(0, own - floor);
    if (lowest <= 0) return null;
    return lowest + (line.gift_wrap ? Number(line.gift_wrap_price) || 0 : 0);
}

/**
 * What the discount may still take off before the order goes under its lowest
 * prices; below zero, how far it already went. Null when it cannot be said: no
 * line has a floor, or the discount went past the floors while another line has
 * none, so it may have come off that one.
 */
export function floorRoom(lines: readonly FloorLine[], floors: readonly (number | null)[], discount: number): number | null {
    if (!floors.some((f) => f !== null)) return null;
    const room = lines.reduce((sum, line, i) => sum + Math.max(0, line.price - (floors[i] ?? line.price)) * line.quantity, 0) - Math.max(0, discount);
    // A line sold under its own floor already is short before any discount.
    const under = lines.reduce((sum, line, i) => sum + Math.max(0, (floors[i] ?? line.price) - line.price) * line.quantity, 0);
    const left = Math.round(room - under);
    return left < 0 && floors.some((f) => f === null) ? null : left;
}
