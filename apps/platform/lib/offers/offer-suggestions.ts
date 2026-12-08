// =====================================================================
// «فيرمي لاحظ»: offer ideas from the shop's own orders
// =====================================================================
// offer_insights (last 90 days, paid lines only) gives the pairs; this
// file turns them into at most two ideas the shop does not have yet:
//   - after: customers ordered A, then B within 30 days -> offer B on the
//     thank-you page after an order of A.
//   - form: A and B were ordered together -> an add-on box for B in A's
//     order form.
// A small cut on the store price (Ali: small cuts sell), never at or below
// cost. An idea the merchant closed with «مو هسه» stays away 30 days.
// =====================================================================

import { z } from "zod";
import { hiddenReason, storePrice, type BumpRow, type DealRow, type OfferProduct } from "./offers-view";

export const SUGGESTION_SNOOZE_DAYS = 30;
/** Most ideas the page shows at once. */
export const MAX_SUGGESTIONS = 2;
/** The idea's price: about 9% off, to the nearest 1,000. */
const SUGGESTED_CUT = 0.91;

const pairSchema = z.object({ from_id: z.string(), to_id: z.string(), count: z.number().int() });
const quantitySchema = z.object({ product_id: z.string(), orders: z.number().int(), multi: z.number().int() });

export const offerInsightsSchema = z.object({
    later: z.array(pairSchema).catch([]),
    together: z.array(pairSchema).catch([]),
    quantity: z.array(quantitySchema).catch([]),
});
export type OfferInsights = z.infer<typeof offerInsightsSchema>;
export const EMPTY_INSIGHTS: OfferInsights = { later: [], together: [], quantity: [] };

export interface OfferSuggestion {
    key: string;
    kind: "after" | "form";
    fromId: string;
    toId: string;
    /** Customers (after) or orders (form) behind the idea. */
    count: number;
    price: number;
    storePrice: number;
}

/** A small cut on the store price, or null when that would not earn
 *  (at or below cost) or the price is too low to cut. */
export function suggestedPrice(store: number, cost: number | null | undefined): number | null {
    if (!(store > 1000)) return null;
    let price = Math.round((store * SUGGESTED_CUT) / 1000) * 1000;
    if (price >= store) price = store - 1000;
    if (price <= 0) return null;
    if (cost != null && cost > 0 && price <= cost) return null;
    return price;
}

export function buildSuggestions({
    insights,
    deals,
    bumps,
    products,
    dismissed,
}: {
    insights: OfferInsights;
    deals: readonly DealRow[];
    bumps: readonly BumpRow[];
    products: ReadonlyMap<string, OfferProduct>;
    /** Keys closed with «مو هسه» and still snoozed. */
    dismissed: ReadonlySet<string>;
}): OfferSuggestion[] {
    // An order of A already opens an after-order offer when a deal names A,
    // or names no product and no category (any order).
    const dealCovers = (fromId: string) =>
        deals.some(
            (d) => d.trigger_product_ids.includes(fromId) || (d.trigger_product_ids.length === 0 && d.trigger_category_ids.length === 0),
        );
    // An add-on in A's form would compete with a thank-you offer after A
    // that already sells B (as the offer or its last chance).
    const bumpCovers = (fromId: string, toId: string) =>
        bumps.some((b) => b.product_id === fromId && b.bump_product_id === toId) ||
        deals.some((d) => d.trigger_product_ids.includes(fromId) && (d.offer_product_id === toId || d.last_chance_product_id === toId));

    const out: OfferSuggestion[] = [];
    const seenPairs = new Set<string>();
    const candidates = [
        ...insights.later.map((p) => ({ ...p, kind: "after" as const })),
        ...insights.together.map((p) => ({ ...p, kind: "form" as const })),
    ].sort((a, b) => b.count - a.count);

    for (const c of candidates) {
        if (out.length >= MAX_SUGGESTIONS) break;
        const key = `${c.kind}:${c.from_id}:${c.to_id}`;
        const pair = [c.from_id, c.to_id].sort().join(":");
        if (dismissed.has(key) || seenPairs.has(pair)) continue;
        const from = products.get(c.from_id);
        const to = products.get(c.to_id);
        if (!from || !to || hiddenReason(from) !== null || hiddenReason(to) !== null) continue;
        if (c.kind === "after" ? dealCovers(c.from_id) : bumpCovers(c.from_id, c.to_id)) continue;
        const store = storePrice(to);
        const price = suggestedPrice(store, to.cost);
        if (price === null) continue;
        seenPairs.add(pair);
        out.push({ key, kind: c.kind, fromId: c.from_id, toId: c.to_id, count: c.count, price, storePrice: store });
    }
    return out;
}
