// =====================================================================
// The Offers page, as numbers and lanes
// =====================================================================
// Pure: the rows the page reads (after-order offers, order-form add-ons,
// the counts from offer_stats) in, what each card shows out. The rules
// themselves (plans, the add-on price, below cost, the refusal watch) live
// in @scheniders/shared, the same ones the store and the database follow.
// =====================================================================

import { z } from "zod";
import {
    bumpPrice,
    offerLossPerUnit,
    refusalWatch,
    type OfferPlacement,
    type OfferSource,
} from "@scheniders/shared";

// ── Rows ──────────────────────────────────────────────────────────────

export const dealRowSchema = z.object({
    id: z.string(),
    name: z.string().nullable(),
    offer_product_id: z.string(),
    trigger_product_ids: z.array(z.string()).nullable().transform((v) => v ?? []),
    trigger_category_ids: z.array(z.string()).nullable().transform((v) => v ?? []),
    offer_price: z.number(),
    window_minutes: z.number(),
    is_active: z.boolean(),
    look: z.enum(["card", "story"]).catch("card"),
    copy: z.unknown().nullable(),
    last_chance_product_id: z.string().nullable(),
    last_chance_price: z.number().nullable(),
    loss_confirmed_at: z.string().nullable(),
    display_order: z.number().nullable(),
    starts_at: z.string().nullish().transform((v) => v ?? null),
    ends_at: z.string().nullish().transform((v) => v ?? null),
});
export type DealRow = z.infer<typeof dealRowSchema>;

export const bumpRowSchema = z.object({
    id: z.string(),
    product_id: z.string(),
    bump_product_id: z.string(),
    discount_percentage: z.coerce.number(),
    fixed_price: z.number().nullable(),
    is_active: z.boolean().nullable().transform((v) => v !== false),
    headline: z.string().nullable(),
    description: z.string().nullable(),
    display_order: z.number().nullable(),
    loss_confirmed_at: z.string().nullable(),
    starts_at: z.string().nullish().transform((v) => v ?? null),
    ends_at: z.string().nullish().transform((v) => v ?? null),
});
export type BumpRow = z.infer<typeof bumpRowSchema>;

const count = z.coerce.number().catch(0);

export const offerStatsSchema = z.object({
    events: z
        .array(
            z.object({
                source: z.enum(["deal", "bump"]),
                offer_id: z.string(),
                placement: z.string(),
                shown: count,
                taken: count,
                declined: count,
            }),
        )
        .catch([]),
    lines: z
        .array(
            z.object({
                source: z.string().nullable(),
                offer_id: z.string().nullable(),
                placement: z.string().nullable(),
                orders: count,
                delivered_orders: count,
                returned_orders: count,
                delivered_qty: count,
                returned_qty: count,
                delivered_revenue: count,
                delivered_cost: z.coerce.number().nullable().catch(null),
                cost_missing: z.boolean().nullable().catch(null),
            }),
        )
        .catch([]),
    baseline: z.object({ closed: count, returned: count }).catch({ closed: 0, returned: 0 }),
    can_see_cost: z.boolean().catch(false),
});
export type OfferStats = z.infer<typeof offerStatsSchema>;

export const EMPTY_STATS: OfferStats = { events: [], lines: [], baseline: { closed: 0, returned: 0 }, can_see_cost: false };

// ── Numbers on a card ─────────────────────────────────────────────────

export interface OfferNumbers {
    shown: number;
    taken: number;
    declined: number;
    /** Orders with the offer's line that were delivered. */
    delivered: number;
    /** Orders with the offer's line that came back. */
    returned: number;
    /** What the delivered units earned over their cost, or null: the caller
     *  may not see cost, or some delivered unit has no cost on file. */
    profit: number | null;
    /** Orders with this offer come back clearly more often than the rest. */
    refusalWarning: boolean;
}

const sum = <T>(rows: readonly T[], pick: (r: T) => number) => rows.reduce((n, r) => n + pick(r), 0);

/** One offer's numbers (or a group's, for add-ons kept as one row per
 *  trigger product), every placement together: a deal's last chance and
 *  the confirm helper count for the same offer. Only `placements` when
 *  given. */
export function offerNumbers(
    stats: OfferStats,
    source: OfferSource,
    offerIds: string | readonly string[],
    placements?: readonly OfferPlacement[],
): OfferNumbers {
    const ids = new Set(typeof offerIds === "string" ? [offerIds] : offerIds);
    const inScope = (placement: string | null) =>
        !placements || (placement !== null && (placements as readonly string[]).includes(placement));
    const events = stats.events.filter((e) => e.source === source && ids.has(e.offer_id) && inScope(e.placement));
    const lines = stats.lines.filter((l) => l.source === source && l.offer_id !== null && ids.has(l.offer_id) && inScope(l.placement));
    return numbersOf(stats, events, lines);
}

/** Every offer of the shop together, for the strip at the top. */
export function shopNumbers(stats: OfferStats): OfferNumbers & { orders: number } {
    return { ...numbersOf(stats, stats.events, stats.lines), orders: sum(stats.lines, (l) => l.orders) };
}

function numbersOf(stats: OfferStats, events: OfferStats["events"], lines: OfferStats["lines"]): OfferNumbers {
    const delivered = sum(lines, (l) => l.delivered_orders);
    const returned = sum(lines, (l) => l.returned_orders);
    const costKnown =
        stats.can_see_cost && lines.every((l) => l.cost_missing !== true && (l.delivered_qty === 0 || l.delivered_cost !== null));
    return {
        shown: sum(events, (e) => e.shown),
        taken: sum(events, (e) => e.taken),
        declined: sum(events, (e) => e.declined),
        delivered,
        returned,
        profit: costKnown ? Math.round(sum(lines, (l) => l.delivered_revenue - (l.delivered_cost ?? 0))) : null,
        refusalWarning: refusalWatch({ closed: delivered + returned, returned }, stats.baseline),
    };
}

/** How many of every 100 closed orders came back, or null with none closed. */
export function returnRate(closed: number, returned: number): number | null {
    return closed > 0 ? Math.round((returned / closed) * 100) : null;
}

/** "3 of 40" as a whole percentage, or null before anyone saw it. */
export function takeRate(n: Pick<OfferNumbers, "shown" | "taken">): number | null {
    return n.shown > 0 ? Math.round((n.taken / n.shown) * 100) : null;
}

// ── Prices ────────────────────────────────────────────────────────────

/** What the shopper pays for one unit of an add-on: the merchant's fixed
 *  price, else the percentage off the product's price today. */
export function addOnPrice(bump: Pick<BumpRow, "discount_percentage" | "fixed_price">, productPrice: number): number {
    return bumpPrice(productPrice, bump);
}

/** What one delivered unit at `price` loses, or 0, or null with no cost on
 *  file (or a cost this member may not see). */
export function lossPerUnit(price: number, cost: number | null | undefined): number | null {
    return offerLossPerUnit(price, cost);
}

// ── The product an offer sells ────────────────────────────────────────

/** The product fields the page reads. */
export interface OfferProduct {
    id: string;
    name: string;
    short_name?: string | null;
    price: number;
    website_price?: number | null;
    cost?: number | null;
    image_url?: string | null;
    status: string;
    is_archived: boolean;
    is_supply: boolean;
    is_visible?: boolean;
    storefront_sold_out?: boolean;
    storefront_stock?: number | null;
    category_id?: string | null;
    variants?: ReadonlyArray<{ is_enabled?: boolean | null; price?: number | null; cost?: number | null }>;
}

/** The price the store sells it at today (before any offer). */
export const storePrice = (p: Pick<OfferProduct, "price" | "website_price">): number =>
    p.website_price != null && p.website_price > 0 ? p.website_price : p.price;

/** Why the store does not show an offer for this product right now, or
 *  null when it does. The storefront's own bar: live, visible, not sold by
 *  size or colour, not switched out of stock. */
export type HiddenReason = "missing" | "not_live" | "out_of_stock" | "by_variant";

export function hiddenReason(p: OfferProduct | undefined): HiddenReason | null {
    if (!p) return "missing";
    if (p.is_archived || p.is_supply || p.status !== "active" || p.is_visible === false) return "not_live";
    if ((p.variants ?? []).some((v) => v.is_enabled !== false)) return "by_variant";
    if (p.storefront_sold_out || (p.storefront_stock != null && p.storefront_stock <= 0)) return "out_of_stock";
    return null;
}

// ── Saving ────────────────────────────────────────────────────────────

/** What the database said when it refused an offer's price. */
export type OfferSaveRefusal = "cost_missing" | "below_cost" | "duplicate" | null;

/** The offer price guard (tg_offer_value_guard) and the one-add-on-per-pair
 *  key answer in words the page shows. */
export function offerSaveRefusal(error: unknown): OfferSaveRefusal {
    if (typeof error !== "object" || error === null) return null;
    const { message, code } = error as { message?: unknown; code?: unknown };
    if (message === "offer_cost_missing") return "cost_missing";
    if (message === "offer_below_cost") return "below_cost";
    if (code === "23505") return "duplicate";
    return null;
}

// ── Order-form add-ons as the page groups them ────────────────────────

/** The add-on box is one row per (product ordered, add-on product). The
 *  page shows rows that offer the same add-on at the same price and words
 *  as one offer with several trigger products. */
export interface BumpGroup {
    key: string;
    rows: BumpRow[];
    bump_product_id: string;
    discount_percentage: number;
    fixed_price: number | null;
    headline: string | null;
    /** On while any of its rows is on. */
    is_active: boolean;
    trigger_product_ids: string[];
    /** Some row was saved below cost on purpose. */
    loss_confirmed: boolean;
    /** The group's dates (rows saved together share them). */
    starts_at: string | null;
    ends_at: string | null;
}

export function groupBumps(rows: readonly BumpRow[]): BumpGroup[] {
    const groups = new Map<string, BumpGroup>();
    for (const row of rows) {
        const key = [row.bump_product_id, row.fixed_price ?? "", row.fixed_price == null ? row.discount_percentage : "", row.headline?.trim() ?? "", row.starts_at ?? "", row.ends_at ?? ""].join("|");
        const group = groups.get(key);
        if (group) {
            group.rows.push(row);
            group.trigger_product_ids.push(row.product_id);
            group.is_active ||= row.is_active;
            group.loss_confirmed ||= row.loss_confirmed_at !== null;
        } else {
            groups.set(key, {
                key,
                rows: [row],
                bump_product_id: row.bump_product_id,
                discount_percentage: row.discount_percentage,
                fixed_price: row.fixed_price,
                headline: row.headline,
                is_active: row.is_active,
                trigger_product_ids: [row.product_id],
                loss_confirmed: row.loss_confirmed_at !== null,
                starts_at: row.starts_at,
                ends_at: row.ends_at,
            });
        }
    }
    return [...groups.values()];
}

/** What saving an add-on group writes: one row per trigger product (an
 *  existing row for the same pair is updated in place, whichever group it
 *  sat in, so its counts stay), and the group's old rows that no longer
 *  have a trigger go. */
export function bumpGroupWrites(
    allRows: readonly BumpRow[],
    previous: readonly BumpRow[],
    bumpProductId: string,
    triggerProductIds: readonly string[],
): { upsertFor: string[]; removeIds: string[] } {
    const triggers = [...new Set(triggerProductIds)].filter((id) => id !== bumpProductId);
    const kept = new Set(
        allRows.filter((r) => r.bump_product_id === bumpProductId && triggers.includes(r.product_id)).map((r) => r.id),
    );
    return { upsertFor: triggers, removeIds: previous.filter((r) => !kept.has(r.id)).map((r) => r.id) };
}

// ── Losing money ──────────────────────────────────────────────────────

/** True when an offer sells below cost: by the cost this member sees, or by
 *  the mark the database keeps only while some price is below cost. */
export function isLosing(prices: ReadonlyArray<{ price: number | null; cost: number | null | undefined }>, lossConfirmed: boolean): boolean {
    if (lossConfirmed) return true;
    return prices.some(({ price, cost }) => price !== null && (lossPerUnit(price, cost) ?? 0) > 0);
}

/** Every offer's numbers at one placement (the confirm helper's lane). */
export function placementNumbers(stats: OfferStats, placement: OfferPlacement): OfferNumbers {
    return numbersOf(
        stats,
        stats.events.filter((e) => e.placement === placement),
        stats.lines.filter((l) => l.placement === placement),
    );
}

// ── The editor's checks ───────────────────────────────────────────────

/** A whole IQD amount typed by the merchant, or null. */
export function parseAmount(text: string): number | null {
    const digits = text.replace(/[^\d٠-٩]/g, "").replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)));
    if (!digits) return null;
    const n = Number(digits);
    return Number.isSafeInteger(n) && n > 0 ? n : null;
}

/** What still stops an offer from saving, in the order the page asks. */
export type OfferDraftProblem = "offer" | "trigger" | "price" | "price_high" | "percent" | "last_price" | "last_high";

export interface OfferDraftCheck {
    type: "form" | "after";
    offerProduct: Pick<OfferProduct, "price" | "website_price"> | undefined;
    triggerCount: number;
    priceMode: "fixed" | "percent";
    price: number | null;
    percent: number | null;
    lastChance: { product: Pick<OfferProduct, "price" | "website_price"> | undefined; price: number | null } | null;
}

export function offerDraftProblem(d: OfferDraftCheck): OfferDraftProblem | null {
    if (!d.offerProduct) return "offer";
    if (d.type === "form" && d.triggerCount === 0) return "trigger";
    if (d.type === "form" && d.priceMode === "percent") {
        if (d.percent === null || d.percent < 1 || d.percent > 99) return "percent";
    } else {
        if (d.price === null) return "price";
        if (d.price >= storePrice(d.offerProduct)) return "price_high";
    }
    if (d.type === "after" && d.lastChance) {
        if (!d.lastChance.product) return "last_price";
        if (d.lastChance.price === null) return "last_price";
        if (d.lastChance.price >= storePrice(d.lastChance.product)) return "last_high";
    }
    return null;
}
