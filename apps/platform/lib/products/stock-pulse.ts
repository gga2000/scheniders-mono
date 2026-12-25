import { z } from "zod";
import type { Product } from "@/types/product";
import { shelfLines } from "./stock-value";

const DAY = 86_400_000;

/** stock_pulse's rows: one per product (no variant), and one more per size. */
export const stockPulseSchema = z.array(
    z
        .object({
            product_id: z.string(),
            variant_id: z.string().nullable(),
            sold_30d: z.coerce.number(),
            sold_90d: z.coerce.number(),
            last_sold_at: z.string().nullable(),
            last_in_at: z.string().nullable(),
            shelf_30d: z.coerce.number(),
            shelf_90d: z.coerce.number(),
        })
        .transform((r) => ({
            productId: r.product_id,
            variantId: r.variant_id,
            sold30: r.sold_30d,
            sold90: r.sold_90d,
            lastSoldAt: r.last_sold_at,
            lastInAt: r.last_in_at,
            shelf30: r.shelf_30d,
            shelf90: r.shelf_90d,
        })),
);
export type Pulse = z.output<typeof stockPulseSchema>[number];

/** The pulse of a product or of one size, by its own id. */
export type PulseMap = ReadonlyMap<string, Pulse>;

export const pulseMap = (rows: readonly Pulse[]): PulseMap => new Map(rows.map((r) => [r.variantId ?? r.productId, r]));

/** Fewer days on the shelf than this say little about how fast it sells. */
const ENOUGH_SHELF_DAYS = 10;

/**
 * Pieces a day while it was there to sell: a size that ran out ten days ago
 * did not get slower, it had nothing left. The last 30 days when they say
 * enough, otherwise the last 90.
 */
export function dailyRate(pulse: Pick<Pulse, "sold30" | "sold90" | "shelf30" | "shelf90"> | undefined): number {
    if (!pulse) return 0;
    if (pulse.sold30 > 0 && pulse.shelf30 >= ENOUGH_SHELF_DAYS) return pulse.sold30 / pulse.shelf30;
    return pulse.sold90 / Math.max(pulse.shelf90, ENOUGH_SHELF_DAYS);
}

/** No sale for this long and the money in it is asleep. */
export const SLEEP_DAYS = 60;

export interface SleepRow {
    product: Product;
    /** Days since the last sale, or since it came in when that is later. */
    days: number;
    /** It never sold (in the last year), or not since the last pieces came in. */
    since: "sale" | "arrival";
    pieces: number;
    /** What the pieces cost; null when the product has no cost yet. */
    cost: number | null;
}

/**
 * The products whose pieces sold nothing in 60 days, the most money first.
 * Pieces that came in last week are not asleep, whatever the last sale was,
 * and neither are pieces that were typed in: those are no arrival in the
 * ledger, but the product was not there to sell before them.
 */
export function sleepRows(products: readonly Product[], pulses: PulseMap, now: number): SleepRow[] {
    const rows: SleepRow[] = [];
    for (const product of products) {
        if (product.is_supply || product.is_filler) continue;
        const pulse = pulses.get(product.id);
        // Not in the answer yet: a product made a moment ago.
        if (!pulse) continue;
        const shelf = shelfLines(product);
        const pieces = shelf.reduce((n, line) => n + line.pieces, 0);
        if (pieces === 0) continue;
        const sold = pulse.lastSoldAt ? Date.parse(pulse.lastSoldAt) : -Infinity;
        const arrived = Date.parse(pulse.lastInAt ?? product.created_at);
        const days = Math.floor((now - Math.max(sold, arrived)) / DAY);
        if (days < SLEEP_DAYS || pulse.shelf90 < SLEEP_DAYS) continue;
        const known = shelf.every((line) => line.pieces === 0 || line.cost !== null);
        rows.push({
            product,
            days,
            since: sold >= arrived ? "sale" : "arrival",
            pieces,
            cost: known ? shelf.reduce((n, line) => n + line.pieces * (line.cost ?? 0), 0) : null,
        });
    }
    return rows.sort((a, b) => (b.cost ?? 0) - (a.cost ?? 0) || b.pieces - a.pieces || b.days - a.days);
}

/** The products that carry another: the month's best sellers that are awake, in the store and in stock. */
export function bestCarriers(products: readonly Product[], pulses: PulseMap, asleep: ReadonlySet<string>, count: number): Product[] {
    return products
        .filter((p) => !p.is_supply && !p.is_filler && !p.is_archived && p.is_visible !== false && !asleep.has(p.id))
        .filter((p) => (p.stock_quantity ?? 0) - (p.reserved_quantity ?? 0) > 0)
        .map((product) => ({ product, sold: pulses.get(product.id)?.sold30 ?? 0 }))
        .filter((c) => c.sold > 0)
        .sort((a, b) => b.sold - a.sold)
        .slice(0, count)
        .map((c) => c.product);
}
