import type { StockLane, StockTodayItem } from "@/lib/orders/stock-today";

// =============================================
// THE ONE SHORT LINE (many-item board, ideas 8 and 9)
//
// In a 6-line order with one piece missing, the merchant should see which
// line is short, not hunt for it. A line is short when its own pile (new box
// or open box, of its size) cannot cover it:
//  - new / contacted: what is free now (on hand − confirmed) is below the
//    line's quantity. Waiting orders hold nothing, so they do not count.
//  - confirmed: the order already holds its pieces; the line is short only
//    when its pile is oversold (free below zero).
// Other statuses have left the shelf or never will: nothing is short.
// =============================================

export interface StockedLine {
    product_id?: string | null;
    variant_id?: string | null;
    is_open_box?: boolean | null;
    quantity: number;
}

const OPEN_STATUSES = new Set(["new", "contacted", "confirmed"]);

/** One line's identity for stock: product, size, and which pile it takes from. */
export function stockLineKey(line: Pick<StockedLine, "product_id" | "variant_id" | "is_open_box">): string {
    return `${line.product_id ?? ""}|${line.variant_id ?? ""}|${line.is_open_box ? "open" : "new"}`;
}

function laneFor(line: StockedLine, stock: readonly StockTodayItem[]): StockLane | null {
    const row = stock.find((s) => s.productId === line.product_id && (s.variantId ?? null) === (line.variant_id ?? null));
    if (!row) return null;
    return line.is_open_box ? row.openBox : row.fresh;
}

/**
 * The lines short of stock, by stockLineKey, with what is free of each.
 * Only orders of two lines or more: a one-line order is already covered by
 * the stock warning when confirming.
 */
export function shortLines(status: string, lines: readonly StockedLine[], stock: readonly StockTodayItem[]): Map<string, { left: number }> {
    const out = new Map<string, { left: number }>();
    if (!OPEN_STATUSES.has(status) || lines.length < 2) return out;
    // The same pile on two lines (e.g. merged later) is counted once, for the pieces of both.
    const need = new Map<string, { line: StockedLine; quantity: number }>();
    for (const line of lines) {
        if (!line.product_id || !Number.isFinite(line.quantity)) continue;
        const key = stockLineKey(line);
        const seen = need.get(key);
        need.set(key, { line, quantity: (seen?.quantity ?? 0) + line.quantity });
    }
    for (const [key, { line, quantity }] of need) {
        const lane = laneFor(line, stock);
        if (!lane) continue;
        const short = status === "confirmed" ? lane.left < 0 : lane.left < quantity;
        if (short) out.set(key, { left: Math.max(0, lane.left) });
    }
    return out;
}

/** Other sizes of the same product with enough free for this line, for «بدّله». */
export function swapOptions(line: StockedLine, stock: readonly StockTodayItem[]): StockTodayItem[] {
    return stock.filter((s) => {
        if (s.productId !== line.product_id || !s.variantId || s.variantId === line.variant_id) return false;
        const lane = line.is_open_box ? s.openBox : s.fresh;
        return lane !== null && lane.left >= line.quantity;
    });
}
