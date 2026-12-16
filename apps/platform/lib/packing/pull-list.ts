import { amountOf, formatAmount, soldBy } from "@scheniders/shared";
import { mergeOrderItems } from "@/lib/merge-order-items";
import type { StockTodayItem } from "@/lib/orders/stock-today";
import type { Order, OrderItem } from "@/types/order";

/**
 * The pull list of a run: every product the ticked orders need, summed, so
 * the packer walks to the shelf once instead of once per order. Pieces inside
 * orders with several products count too, which the desk's own group pills
 * («اسحب 24 قطعة») leave out.
 */
export interface PullLine {
    /** Stable id of the line: product (and size, and open box) or, without a product id, the name. */
    key: string;
    name: string;
    /** The size picked, when the product is sold in sizes. */
    variantName: string | null;
    imageUrl: string | null;
    openBox: boolean;
    /** Units to take off the shelf (steps, for a product sold by the kilo, metre or litre). */
    pieces: number;
    /** What `pieces` weighs or measures («2.5 كغم»), for a product sold by an amount; null for pieces. */
    amount: string | null;
    /** Orders that need it. */
    orders: number;
    /** On the shelf now, from Stock today; null when the shop does not count this product. */
    onHand: number | null;
    /** The shelf holds fewer than the run needs. */
    short: boolean;
}

type PullOrder = Pick<Order, "id" | "items">;
type PullItem = Pick<OrderItem, "name" | "quantity" | "product_id" | "variant_id" | "variant_name" | "image_url" | "is_open_box" | "box_pieces" | "unit" | "unit_step">;

function quantityOf(item: Pick<OrderItem, "quantity">): number {
    return typeof item.quantity === "number" && Number.isFinite(item.quantity) && item.quantity >= 1 ? item.quantity : 1;
}

export function pullKey(item: Pick<PullItem, "name" | "product_id" | "variant_id" | "is_open_box">): string {
    const base = item.product_id ? `p:${item.product_id}:${item.variant_id ?? ""}` : `n:${item.name.trim()}`;
    return item.is_open_box ? `${base}:open` : base;
}

function shelfOf(stock: readonly StockTodayItem[], item: Pick<PullItem, "product_id" | "variant_id" | "is_open_box">): number | null {
    if (!item.product_id) return null;
    const row = stock.find((s) => s.productId === item.product_id && (s.variantId ?? null) === (item.variant_id ?? null));
    if (!row) return null;
    return item.is_open_box ? (row.openBox?.onHand ?? null) : row.fresh.onHand;
}

/** The lines of the pull list, most pieces first. `stock` may be empty while Stock today loads. */
export function buildPullList(orders: readonly PullOrder[], stock: readonly StockTodayItem[]): PullLine[] {
    const lines = new Map<string, Omit<PullLine, "amount"> & { seen: Set<string>; soldBy: ReturnType<typeof soldBy> }>();
    const add = (orderId: string, item: PullItem, pieces: number) => {
        const key = pullKey(item);
        const line = lines.get(key) ?? {
            key,
            name: item.name.trim(),
            variantName: item.variant_name?.trim() || null,
            imageUrl: item.image_url || null,
            openBox: item.is_open_box === true,
            pieces: 0,
            soldBy: soldBy(item),
            orders: 0,
            onHand: shelfOf(stock, item),
            short: false,
            seen: new Set<string>(),
        };
        line.pieces += pieces;
        line.imageUrl ??= item.image_url || null;
        if (!line.seen.has(orderId)) {
            line.seen.add(orderId);
            line.orders += 1;
        }
        lines.set(key, line);
    };
    for (const order of orders) {
        for (const item of mergeOrderItems(order.items)) {
            const quantity = quantityOf(item);
            // A build-your-own box is pulled piece by piece: the box itself is not on a shelf.
            if (item.box_pieces && item.box_pieces.length > 0) {
                for (const piece of item.box_pieces) add(order.id, { name: piece.name, quantity: 1, product_id: piece.product_id }, quantity);
            } else {
                add(order.id, item, quantity);
            }
        }
    }
    return [...lines.values()]
        .map((line): PullLine => ({
            key: line.key,
            name: line.name,
            variantName: line.variantName,
            imageUrl: line.imageUrl,
            openBox: line.openBox,
            pieces: line.pieces,
            amount: line.soldBy ? formatAmount(amountOf(line.pieces, line.soldBy.step), line.soldBy.unit) : null,
            orders: line.orders,
            onHand: line.onHand,
            short: line.onHand !== null && line.onHand < line.pieces,
        }))
        .sort((a, b) => b.pieces - a.pieces || a.name.localeCompare(b.name, "ar"));
}

/** Units across the whole list. */
export function pullPieces(lines: readonly PullLine[]): number {
    return lines.reduce((sum, line) => sum + line.pieces, 0);
}
