// =====================================================================
// The offer builder's model: one offer as the sentence the merchant reads
// =====================================================================
// An offer row (public.offers) as a draft the sentence builder edits, the
// row it saves, what the shopper sees, and what the merchant keeps. The
// pricing is the store's own: @scheniders/shared offer-engine, so the
// preview and the kept line show exactly what the store will charge.
//
// Every offer can carry a condition (an amount, a piece count,
// governorates). A price offer with none becomes the product's price on
// every page; with one, the cart gives it as a discount once the cart
// meets it. A delivery offer lowers the fee.
//
// An offer reaches the shopper by itself, or only with a code or a link
// (access "key", public.offer_codes). Only such an offer can take one sum off
// the whole order. Its limits (the first N orders, once per phone) are held
// by the checkout.
// =====================================================================
import { z } from "zod";
import {
    IRAQ_GOVERNORATES,
    offerRuleFromRow,
    offerUnitPrice,
    type GovernorateCode,
    type OfferReward,
    type OfferRow,
} from "@scheniders/shared";

export type ScopeKind = "store" | "group" | "products";
export type RewardKind = "percent" | "amount" | "fixed_price" | "free_delivery" | "delivery_fee" | "order_amount";
/** By itself, or only with a code or a link. */
export type OfferAccess = "auto" | "key";

export const builderOfferSchema = z.object({
    id: z.string(),
    name: z.string().nullable(),
    scope_kind: z.enum(["store", "group", "products"]),
    group_id: z.string().nullable(),
    product_ids: z.array(z.string()).nullable(),
    min_subtotal_iqd: z.number().nullable(),
    min_pieces: z.number().nullable(),
    governorates: z.array(z.string()).nullable(),
    reward_kind: z.enum(["percent", "amount", "fixed_price", "free_delivery", "delivery_fee", "order_amount"]),
    reward_value: z.number().nullable(),
    is_active: z.boolean(),
    combines: z.boolean(),
    starts_at: z.string().nullable(),
    ends_at: z.string().nullable(),
    loss_confirmed_at: z.string().nullable(),
    access: z.enum(["auto", "key"]),
    max_orders: z.number().nullable(),
    once_per_phone: z.boolean(),
    show_left: z.boolean(),
    created_at: z.string(),
});
export type BuilderOfferRow = z.infer<typeof builderOfferSchema>;

export const productGroupSchema = z.object({
    id: z.string(),
    name: z.string(),
    product_ids: z.array(z.string()).nullable(),
});
export type ProductGroupRow = z.infer<typeof productGroupSchema>;

export interface OfferDraft {
    id: string | null;
    scopeKind: ScopeKind;
    groupId: string | null;
    productIds: string[];
    rewardKind: RewardKind;
    /** Percent, IQD off, the fixed price, or the lower delivery fee. */
    rewardValue: number | null;
    minSubtotalIqd: number | null;
    minPieces: number | null;
    governorates: GovernorateCode[];
    /** yyyy-mm-dd, Baghdad day; null = from now / no end. */
    startsOn: string | null;
    endsOn: string | null;
    isActive: boolean;
    access: OfferAccess;
    /** The first N orders only; null = no end to them. */
    maxOrders: number | null;
    oncePerPhone: boolean;
    /** The store tells shoppers how many are left. */
    showLeft: boolean;
}

export const NEW_DRAFT: OfferDraft = {
    id: null,
    scopeKind: "store",
    groupId: null,
    productIds: [],
    rewardKind: "free_delivery",
    rewardValue: null,
    minSubtotalIqd: 50_000,
    minPieces: null,
    governorates: [],
    startsOn: null,
    endsOn: null,
    isActive: true,
    access: "auto",
    maxOrders: null,
    oncePerPhone: false,
    showLeft: false,
};

/** A new offer that starts as a discount instead of a free delivery. */
export const NEW_DISCOUNT_DRAFT: OfferDraft = { ...NEW_DRAFT, rewardKind: "percent", rewardValue: 10 };

const GOVERNORATE_CODES = new Set<string>(IRAQ_GOVERNORATES.map((g) => g.code));
const isGovernorateCode = (v: string): v is GovernorateCode => GOVERNORATE_CODES.has(v);

export const isDeliveryReward = (k: RewardKind): boolean => k === "free_delivery" || k === "delivery_fee";

/** A Baghdad day as the instant it starts (UTC+3, no daylight time). */
export function dayStart(day: string): string {
    return new Date(`${day}T00:00:00+03:00`).toISOString();
}
/** The instant after a Baghdad day ends: the offer runs the whole day. */
export function dayEnd(day: string): string {
    return new Date(new Date(`${day}T00:00:00+03:00`).getTime() + 86_400_000).toISOString();
}
/** The Baghdad day of an instant, yyyy-mm-dd. */
export function baghdadDay(iso: string): string {
    return new Date(Date.parse(iso) + 3 * 3_600_000).toISOString().slice(0, 10);
}
/** The Baghdad day an end instant closes (the day before its midnight). */
export function lastDay(iso: string): string {
    return baghdadDay(new Date(Date.parse(iso) - 1).toISOString());
}

export function draftFromRow(row: BuilderOfferRow): OfferDraft {
    return {
        id: row.id,
        scopeKind: row.scope_kind,
        groupId: row.group_id,
        productIds: row.product_ids ?? [],
        rewardKind: row.reward_kind,
        rewardValue: row.reward_value,
        minSubtotalIqd: row.min_subtotal_iqd,
        minPieces: row.min_pieces,
        governorates: (row.governorates ?? []).filter(isGovernorateCode),
        startsOn: row.starts_at ? baghdadDay(row.starts_at) : null,
        endsOn: row.ends_at ? lastDay(row.ends_at) : null,
        isActive: row.is_active,
        access: row.access,
        maxOrders: row.max_orders,
        oncePerPhone: row.once_per_phone,
        showLeft: row.show_left,
    };
}

/** The most orders a limited offer can count to (offers_max_orders_check). */
export const MAX_ORDERS_LIMIT = 100_000;

/** What the draft is missing before it can be saved; null when ready. */
export type DraftProblem = "products" | "group" | "value" | "percent" | "dates" | "fixed_high" | "max_orders";

export function draftProblem(d: OfferDraft, basePrices: readonly number[]): DraftProblem | null {
    if (d.scopeKind === "products" && d.productIds.length === 0) return "products";
    if (d.scopeKind === "group" && !d.groupId) return "group";
    if (d.rewardKind !== "free_delivery") {
        const v = d.rewardValue;
        if (v === null || !Number.isInteger(v) || v < 0 || (v === 0 && d.rewardKind !== "delivery_fee")) return "value";
        if (d.rewardKind === "percent" && v > 99) return "percent";
        if (d.rewardKind === "fixed_price" && basePrices.length > 0 && basePrices.every((p) => v >= p)) return "fixed_high";
    }
    if (d.startsOn && d.endsOn && d.endsOn < d.startsOn) return "dates";
    if (d.maxOrders !== null && (d.maxOrders < 1 || d.maxOrders > MAX_ORDERS_LIMIT)) return "max_orders";
    return null;
}

/** The row to insert or update. */
export function rowFromDraft(d: OfferDraft, name: string): Omit<BuilderOfferRow, "id" | "created_at" | "loss_confirmed_at"> {
    return {
        name: name.slice(0, 120),
        scope_kind: d.scopeKind,
        group_id: d.scopeKind === "group" ? d.groupId : null,
        product_ids: d.scopeKind === "products" ? [...new Set(d.productIds)] : [],
        min_subtotal_iqd: d.minSubtotalIqd ? d.minSubtotalIqd : null,
        min_pieces: d.minPieces && d.minPieces > 1 ? d.minPieces : null,
        governorates: d.governorates.length > 0 ? d.governorates : null,
        reward_kind: d.rewardKind,
        reward_value: d.rewardKind === "free_delivery" ? null : d.rewardValue,
        is_active: d.isActive,
        combines: true,
        starts_at: d.startsOn ? dayStart(d.startsOn) : null,
        ends_at: d.endsOn ? dayEnd(d.endsOn) : null,
        access: d.access,
        max_orders: d.maxOrders,
        once_per_phone: d.oncePerPhone,
        show_left: d.showLeft && d.maxOrders !== null,
    };
}

/** The draft as the engine's reward. */
export function draftReward(d: OfferDraft): OfferReward | null {
    if (d.rewardKind === "free_delivery") return { kind: "free_delivery" };
    if (d.rewardValue === null) return null;
    return { kind: d.rewardKind, value: d.rewardValue };
}

/** The products a draft touches, of the shop's sellable ones. */
export function draftProducts<P extends { id: string }>(d: OfferDraft, products: readonly P[], groups: readonly ProductGroupRow[]): P[] {
    if (d.scopeKind === "store") return [...products];
    const ids = new Set(d.scopeKind === "products" ? d.productIds : (groups.find((g) => g.id === d.groupId)?.product_ids ?? []));
    return products.filter((p) => ids.has(p.id));
}

export interface KeptProduct {
    id: string;
    name: string;
    image: string | null;
    /** The store price before the offer. */
    before: number;
    /** What the shopper pays per piece. */
    after: number;
    /** Kept per delivered order of one piece; null when no cost is saved. */
    kept: number | null;
}

/**
 * What the merchant keeps per delivered one-piece order, product by
 * product: the price the shopper pays, less the product's cost, less what
 * the shop pays per delivered order (one number, never named), less the
 * delivery the shop now pays when the offer covers it. The worst one comes
 * first: that is the line the merchant must read.
 */
export function keptByProduct(
    d: OfferDraft,
    products: ReadonlyArray<{ id: string; name: string; short_name?: string | null; image_url?: string | null; price: number; cost: number | null }>,
    perOrderIqd: number,
    deliveryFeeIqd: number,
): KeptProduct[] {
    const reward = draftReward(d);
    const deliveryGiven =
        d.rewardKind === "free_delivery"
            ? deliveryFeeIqd
            : d.rewardKind === "delivery_fee" && d.rewardValue !== null
              ? Math.max(0, deliveryFeeIqd - d.rewardValue)
              : 0;
    return products
        .map((p) => {
            const after =
                reward?.kind === "order_amount"
                    ? Math.max(0, p.price - reward.value)
                    : reward && !isDeliveryReward(d.rewardKind)
                      ? (offerUnitPrice(reward, p.price) ?? p.price)
                      : p.price;
            return {
                id: p.id,
                name: p.short_name?.trim() || p.name,
                image: p.image_url ?? null,
                before: p.price,
                after,
                kept: p.cost && p.cost > 0 ? after - p.cost - perOrderIqd - deliveryGiven : null,
            };
        })
        .sort((a, b) => (a.kept ?? Number.POSITIVE_INFINITY) - (b.kept ?? Number.POSITIVE_INFINITY));
}

/** The draft as the store engine reads it once saved (rowFromDraft's row). */
export function draftAsRule(d: OfferDraft) {
    const row = rowFromDraft(d, "");
    return offerRuleFromRow({ ...row, id: d.id ?? "draft", is_active: true, starts_at: null, ends_at: null } satisfies OfferRow);
}

/** Is the draft's discount taken off in the cart, not on the product's price?
 *  With a condition, or when only a code or a link opens it. */
export function isConditionalPrice(d: OfferDraft): boolean {
    return !isDeliveryReward(d.rewardKind) && (d.access === "key" || !!d.minSubtotalIqd || (!!d.minPieces && d.minPieces > 1) || d.governorates.length > 0);
}

/** Where the shopper first meets the offer, for the Offers page's steps:
 *  a plain price offer on the product page, a delivery offer or a discount
 *  with a condition in the cart and the order form. */
export function offerStep(d: OfferDraft): "page" | "cart" {
    return isDeliveryReward(d.rewardKind) || isConditionalPrice(d) ? "cart" : "page";
}

/**
 * The draft's products that already sell at another switched-on offer's
 * price (a price offer with no condition). The cart never takes a second
 * offer off such a piece, so a conditional discount skips them.
 */
export function alreadyOffered<P extends { id: string }>(
    d: OfferDraft,
    others: readonly BuilderOfferRow[],
    products: readonly P[],
    groups: readonly ProductGroupRow[],
): P[] {
    if (!isConditionalPrice(d)) return [];
    const priced = new Set<string>();
    for (const row of others) {
        if (row.id === d.id || !row.is_active) continue;
        const other = draftFromRow(row);
        if (isDeliveryReward(other.rewardKind) || isConditionalPrice(other)) continue;
        for (const p of draftProducts(other, products, groups)) priced.add(p.id);
    }
    return draftProducts(d, products, groups).filter((p) => priced.has(p.id));
}

/** Where an offer stands now. */
export function offerState(row: Pick<BuilderOfferRow, "is_active" | "starts_at" | "ends_at">, now: number): "off" | "soon" | "live" | "over" {
    if (!row.is_active) return "off";
    if (row.ends_at && Date.parse(row.ends_at) <= now) return "over";
    if (row.starts_at && Date.parse(row.starts_at) > now) return "soon";
    return "live";
}
