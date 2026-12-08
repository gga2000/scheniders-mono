// =====================================================================
// Quantity offers («قطعتين بأقل»): a product's price ladder
// =====================================================================
// Stored as product_tiered_pricing rows: a price per piece for a range of
// pieces. The storefront prices with resolveTierPrice and shows the
// ladder with buildPriceLadder (@scheniders/shared), so the Offers page
// writes exactly the rows those read: rung N covers N up to the next
// rung's count minus one, the last rung has no top.
// The merchant thinks in totals («قطعتين بـ 45,000»), so the page asks
// for the total and stores the whole-dinar price per piece.
// =====================================================================

import { z } from "zod";

export const MAX_LADDER_PIECES = 10;

export const tierRowSchema = z.object({
    product_id: z.string(),
    min_quantity: z.number().int(),
    max_quantity: z.number().int().nullable(),
    price: z.coerce.number(),
});
export type TierRow = z.infer<typeof tierRowSchema>;

export interface Rung {
    pieces: number;
    /** What the shopper pays for all the pieces. */
    total: number;
}

/** The rungs above one piece, as totals, from a product's saved rows. */
export function rungsOf(rows: readonly TierRow[]): Rung[] {
    return [...rows]
        .filter((r) => r.min_quantity >= 2)
        .sort((a, b) => a.min_quantity - b.min_quantity)
        .map((r) => ({ pieces: r.min_quantity, total: Math.round(r.price) * r.min_quantity }));
}

/** The whole-dinar price per piece for a total (the shopper pays
 *  pieces x this, so a total that does not split evenly rounds down). */
export const unitOf = (r: Rung): number => Math.floor(r.total / r.pieces);

export type LadderProblem = "pieces" | "repeat" | "total" | "not_cheaper" | "steps";

/** Why these rungs cannot be saved, with the rung's index, or null. */
export function ladderProblem(rungs: readonly Rung[], storePrice: number): { problem: LadderProblem; index: number } | null {
    const seen = new Set<number>();
    let lastUnit = storePrice;
    const sorted = rungs.map((r, index) => ({ ...r, index })).sort((a, b) => a.pieces - b.pieces);
    for (const r of sorted) {
        if (!Number.isInteger(r.pieces) || r.pieces < 2 || r.pieces > MAX_LADDER_PIECES) return { problem: "pieces", index: r.index };
        if (seen.has(r.pieces)) return { problem: "repeat", index: r.index };
        seen.add(r.pieces);
        if (!Number.isInteger(r.total) || r.total <= 0) return { problem: "total", index: r.index };
        const unit = unitOf(r);
        // A piece is never free (a total under the piece count rounds to 0).
        if (unit < 1) return { problem: "total", index: r.index };
        if (unit >= storePrice) return { problem: "not_cheaper", index: r.index };
        // More pieces never cost more per piece than fewer.
        if (unit > lastUnit) return { problem: "steps", index: r.index };
        lastUnit = unit;
    }
    return null;
}

/** The rows to save for these rungs (already checked). */
export function tierRowsOf(rungs: readonly Rung[]): Array<{ min_quantity: number; max_quantity: number | null; price: number }> {
    const sorted = [...rungs].sort((a, b) => a.pieces - b.pieces);
    return sorted.map((r, i) => ({
        min_quantity: r.pieces,
        max_quantity: i + 1 < sorted.length ? sorted[i + 1].pieces - 1 : null,
        price: unitOf(r),
    }));
}

/** Every price row to save for one product: its saved rows for one piece
 *  (set in the product editor) stay, ending below the first rung (the
 *  product editor refuses overlapping rows), then the ladder. When the
 *  ladder is removed, a one-piece row that only ended because of it opens
 *  again, so 2+ pieces go back to the one-piece price. A top the saved ladder had (the product editor can end its last
 *  step, e.g. «2 to 3 pieces») stays on the new last step while it still
 *  fits, so saving never opens a capped price to every count. Prices are
 *  whole dinars. Empty rungs = no ladder. */
export function ladderSaveRows(
    saved: readonly Pick<TierRow, "min_quantity" | "max_quantity" | "price">[],
    rungs: readonly Rung[],
): Array<{ min_quantity: number; max_quantity: number | null; price: number }> {
    const ladder = tierRowsOf(rungs);
    const first = ladder[0]?.min_quantity ?? null;
    const savedStarts = saved.filter((r) => r.min_quantity >= 2).map((r) => r.min_quantity);
    const savedFirst = savedStarts.length > 0 ? Math.min(...savedStarts) : null;
    const single = saved
        .filter((r) => r.min_quantity < 2)
        .map((r) => {
            const open = savedFirst !== null && r.max_quantity === savedFirst - 1 ? null : r.max_quantity;
            return {
                min_quantity: r.min_quantity,
                max_quantity: first === null ? open : Math.min(open ?? first - 1, first - 1),
                price: Math.round(r.price),
            };
        });
    const top = ladderTop(saved);
    const last = ladder[ladder.length - 1];
    if (last && top !== null && top >= last.min_quantity) last.max_quantity = top;
    return [...single, ...ladder];
}

/** The highest count a saved ladder covers, or null when its last step has
 *  no top (every count above it). */
export function ladderTop(rows: readonly Pick<TierRow, "min_quantity" | "max_quantity">[]): number | null {
    const ladder = rows.filter((r) => r.min_quantity >= 2);
    if (ladder.length === 0 || ladder.some((r) => r.max_quantity == null)) return null;
    return Math.max(...ladder.map((r) => r.max_quantity ?? 0));
}

/** The one-piece price a product's ladder steps down from, or why it can
 *  have none. The store prices a ladder per product (the lower of an
 *  option's price and the rung's), so options at different prices would all
 *  get the same price per piece: those products cannot have a ladder. A
 *  saved one-piece row (set in the product editor) lowers it, as the store's
 *  resolveTierPrice does, so 2 pieces never cost more each than 1. */
export function ladderBase(
    product: {
        price: number;
        website_price?: number | null;
        variants?: ReadonlyArray<{ is_enabled?: boolean | null; price?: number | null }>;
    },
    rows: readonly Pick<TierRow, "min_quantity" | "max_quantity" | "price">[] = [],
): { price: number } | { block: "option_prices" } {
    const own = product.website_price != null && product.website_price > 0 ? product.website_price : product.price;
    const prices = new Set((product.variants ?? []).filter((v) => v.is_enabled !== false).map((v) => (v.price != null && v.price > 0 ? v.price : own)));
    if (prices.size > 1) return { block: "option_prices" };
    const [only] = [...prices];
    const listed = only ?? own;
    let one: (typeof rows)[number] | null = null;
    for (const r of rows) {
        if (!Number.isFinite(r.price) || r.price < 0 || r.min_quantity > 1 || (r.max_quantity != null && r.max_quantity < 1)) continue;
        if (!one || r.min_quantity > one.min_quantity) one = r;
    }
    return { price: one ? Math.min(listed, Math.round(one.price)) : listed };
}

/** A first ladder for a product with none: 2 and 3 pieces, about 7% and
 *  12% off per piece, to the nearest 500. */
export function starterRungs(storePrice: number): Rung[] {
    const total = (pieces: number, cut: number) => Math.round((storePrice * pieces * (1 - cut)) / 500) * 500;
    return [
        { pieces: 2, total: total(2, 0.07) },
        { pieces: 3, total: total(3, 0.12) },
    ];
}
