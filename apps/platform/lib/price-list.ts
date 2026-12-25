import { z } from "zod";
import {
    PRICE_LIST_LOOKS,
    PRICE_LIST_MAX,
    PRICE_LIST_PER_PICTURE,
    normalizeArabic,
    priceListItemSchema,
    withOfferPrice,
    type LiveOffers,
    type PriceListItem,
    type PriceListKind,
    type PriceListLook,
    type PriceListProduct,
} from "@scheniders/shared";
import { cardName } from "@scheniders/sections/helpers/product-name";
import type { Product } from "@/lib/supabase";
import { hiddenReason, storePrice } from "@/lib/offers/offers-view";

// «قائمة الأسعار»: the lists as the shop makes them (public.price_lists). What
// the customer opens is drawn from the same entries by @scheniders/sections.

const savedListSchema = z.object({
    look: z.enum(PRICE_LIST_LOOKS),
    link_code: z.string(),
    /** When it was last saved, exactly as the database wrote it: a save names the list it was made on by this. */
    saved_at: z.string(),
    items: z.array(priceListItemSchema),
    /** The last seven days, today included. */
    opens_week: z.number(),
    orders_week: z.number(),
});
export type SavedPriceList = z.infer<typeof savedListSchema>;

/** public.my_price_lists: a list the shop never made is not in it. */
export const myPriceListsSchema = z.object({ retail: savedListSchema.optional(), wholesale: savedListSchema.optional() });
export type MyPriceLists = z.infer<typeof myPriceListsSchema>;

/** public.save_price_list */
export const priceListSaveSchema = z.object({ link_code: z.string(), saved_at: z.string() });

/** When each list was last saved, as the page that changes it knows; null for a list nobody saved yet. */
export type SeenLists = Record<PriceListKind, string | null>;

/** The save was refused: the list was saved from another device after this page read it. */
export const isSavedElsewhere = (error: unknown): boolean => typeof error === "object" && error !== null && "code" in error && error.code === "PT409";

/** Whether the list just read is a later save than the one the page works on. */
export const isLaterSave = (read: SavedPriceList | undefined, seen: string | null): boolean =>
    read !== undefined && (seen === null || Date.parse(read.saved_at) > Date.parse(seen));

/** One product as the maker shows it, ticked or not. */
export interface PriceListRow {
    id: string;
    on: boolean;
    /** Wholesale only; 0 until it is typed. */
    price: number;
    /** Wholesale only: the least pieces at that price. */
    min: number;
}

export interface PriceListDraft {
    look: PriceListLook;
    /** Every product in the list's order, the ticked ones among them; one the store hides is here too when it is on the list. */
    rows: PriceListRow[];
}

/** The least pieces a new wholesale price starts at. */
export const FIRST_MIN_PIECES = 6;

/** The store's own bar for a list: a hidden, archived or draft product never shows on it. */
export const canBeListed = (product: Product): boolean => {
    const reason = hiddenReason(product);
    return reason !== "missing" && reason !== "not_live";
};

/** Shown as sold out in the store, which closes a product only when the shop says so. */
export const isSoldOut = (product: Product): boolean =>
    product.storefront_sold_out === true || (product.storefront_stock != null && product.storefront_stock <= 0);

/**
 * The list as it opens: its saved products in their order, then the rest, best
 * sellers first. A saved product the store hides for now keeps its place and
 * its wholesale price, or the next save would lose both; the page draws only
 * what the store shows. A shop's first retail list starts with one picture's
 * worth of best sellers ticked; wholesale prices can't be guessed, so that one
 * is empty.
 */
export function openDraft(kind: PriceListKind, saved: SavedPriceList | undefined, products: readonly Product[], sold: ReadonlyMap<string, number>): PriceListDraft {
    const kept = saved?.items ?? [];
    const keptIds = new Set(kept.map((item) => item.product_id));
    const rest = products
        .filter((p) => canBeListed(p) && !keptIds.has(p.id))
        .sort((a, b) => (sold.get(b.id) ?? 0) - (sold.get(a.id) ?? 0) || (a.display_order ?? 0) - (b.display_order ?? 0));
    const first = kind === "retail" && !saved ? new Set(rest.filter((p) => !isSoldOut(p)).slice(0, PRICE_LIST_PER_PICTURE).map((p) => p.id)) : null;
    return {
        look: saved?.look ?? PRICE_LIST_LOOKS[0],
        rows: [
            ...kept.map((item) => ({ id: item.product_id, on: true, price: item.price_iqd ?? 0, min: item.min_pieces ?? FIRST_MIN_PIECES })),
            ...rest.map((p) => ({ id: p.id, on: first?.has(p.id) ?? false, price: 0, min: FIRST_MIN_PIECES })),
        ],
    };
}

/** A ticked wholesale product still without its price: it waits off the list. */
export const waitsForPrice = (kind: PriceListKind, row: PriceListRow): boolean => kind === "wholesale" && row.on && row.price <= 0;

/** What is saved and shown: ticked, and priced when the list has its own prices. */
export function draftItems(kind: PriceListKind, draft: PriceListDraft): PriceListItem[] {
    return draft.rows
        .filter((row) => row.on && !waitsForPrice(kind, row))
        .slice(0, PRICE_LIST_MAX)
        .map((row) => ({
            product_id: row.id,
            price_iqd: kind === "wholesale" ? row.price : null,
            min_pieces: kind === "wholesale" ? Math.max(1, row.min) : null,
        }));
}

/** The smallest note a customer pays with. */
const NOTE = 250;

/** So much percent under the store's price, down to a whole note. */
export const wholesalePrice = (price: number, percent: number): number =>
    Math.max(NOTE, Math.floor((price * (100 - percent)) / 100 / NOTE) * NOTE);

/** Something odd about a typed wholesale price: under what it cost, or no cheaper than one piece from the store. */
export function priceWarning(price: number, retail: number, cost: number | undefined): "belowCost" | "aboveStore" | null {
    if (price <= 0) return null;
    if (cost && price < cost) return "belowCost";
    return price >= retail ? "aboveStore" : null;
}

/** The product as the store prices it today, the shop's plain offers in. */
export function listProduct(product: Product, category: string | null, live: LiveOffers | null, now: Date): PriceListProduct {
    const price = storePrice(product);
    const priced = withOfferPrice(
        {
            id: product.id,
            price,
            compare_at_price: product.compare_at_price,
            variants: (product.variants ?? [])
                .filter((v) => v.is_enabled !== false)
                .sort((a, b) => (a.display_order ?? Infinity) - (b.display_order ?? Infinity) || 0)
                .map((v) => ({ name: v.name ?? null, price: v.price ?? price })),
        },
        live,
        now,
    );
    return {
        ...priced,
        name: cardName(product),
        image_url: product.image_url,
        size_ml: product.size_ml,
        brand: product.brand,
        sell_unit: product.sell_unit,
        unit_step: product.unit_step,
        category,
        soldOut: isSoldOut(product),
    };
}

/** Whether a product answers the search, by any of its names or its category. */
export function matchesSearch(product: Product, category: string | null, search: string): boolean {
    const wanted = normalizeArabic(search).toLowerCase().trim();
    if (!wanted) return true;
    const text = normalizeArabic([product.name, product.display_name, product.short_name, product.sku, category].filter(Boolean).join(" ")).toLowerCase();
    return wanted.split(/\s+/).every((word) => text.includes(word));
}
