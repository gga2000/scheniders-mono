// =====================================================================
// The confirm helper: which offer to suggest on a new order
// =====================================================================
// Pure. The same bar as the database's confirm_helper_offer (which has the
// last word when staff press «ضيفه للطلب»): a paid line triggers the offer,
// the offered product is not already in the order and is sellable as one
// plain unit, an after-order offer is cheaper than the store's price and an
// add-on never costs more. After-order offers come first, in the shop's
// order, then the add-ons.
// =====================================================================

import { hasOfferLine, offerInDates, type OfferSource } from "@scheniders/shared";
import { addOnPrice, hiddenReason, storePrice, type BumpRow, type DealRow, type OfferProduct } from "./offers-view";

/** Statuses the helper works in: before the order is confirmed. */
export const CONFIRM_HELPER_STATUSES = ["new", "contacted", "no_response"] as const;

export interface HelperOrder {
    status: string;
    needs_attention?: boolean | null;
    items: unknown;
}

export interface HelperOffer {
    source: OfferSource;
    id: string;
    product: OfferProduct;
    /** What the customer pays for it. */
    price: number;
    /** The store's price today, for "instead of". */
    storePrice: number;
}

interface LineLike {
    product_id?: unknown;
    price?: unknown;
}

/** Whether the helper may show on this order at all. */
export function helperOrderOpen(order: HelperOrder): boolean {
    return (
        (CONFIRM_HELPER_STATUSES as readonly string[]).includes(order.status) &&
        order.needs_attention !== true &&
        !hasOfferLine(order.items)
    );
}

export function pickHelperOffer(
    order: HelperOrder,
    deals: readonly DealRow[],
    bumps: readonly BumpRow[],
    products: ReadonlyMap<string, OfferProduct>,
): HelperOffer | null {
    if (!helperOrderOpen(order)) return null;
    const lines: LineLike[] = Array.isArray(order.items) ? (order.items as LineLike[]) : [];
    const ordered = new Set(lines.map((l) => l.product_id).filter((id): id is string => typeof id === "string"));
    const paid = new Set(
        lines.filter((l) => typeof l.price === "number" && l.price > 0).map((l) => l.product_id).filter((id): id is string => typeof id === "string"),
    );
    if (paid.size === 0) return null;
    const paidCategories = new Set([...paid].map((id) => products.get(id)?.category_id).filter((c): c is string => !!c));

    const sellable = (productId: string): OfferProduct | null => {
        if (ordered.has(productId)) return null;
        const product = products.get(productId);
        return product && hiddenReason(product) === null ? product : null;
    };

    for (const deal of deals) {
        if (!deal.is_active || !offerInDates(deal)) continue;
        const anyOrder = deal.trigger_product_ids.length === 0 && deal.trigger_category_ids.length === 0;
        const triggered =
            anyOrder || deal.trigger_product_ids.some((id) => paid.has(id)) || deal.trigger_category_ids.some((id) => paidCategories.has(id));
        if (!triggered) continue;
        const product = sellable(deal.offer_product_id);
        if (!product) continue;
        const base = storePrice(product);
        if (deal.offer_price <= 0 || deal.offer_price >= base) continue;
        return { source: "deal", id: deal.id, product, price: deal.offer_price, storePrice: base };
    }

    for (const bump of bumps) {
        if (!bump.is_active || !offerInDates(bump) || !paid.has(bump.product_id)) continue;
        const product = sellable(bump.bump_product_id);
        if (!product) continue;
        const base = storePrice(product);
        const price = addOnPrice(bump, base);
        if (price <= 0 || price > base) continue;
        return { source: "bump", id: bump.id, product, price, storePrice: base };
    }
    return null;
}

/** What the confirm helper's RPCs say when they refuse. */
export type HelperRefusal = "order_changed" | "offer_not_available" | "order_moved_on" | "order_has_offer" | "other";

export function helperRefusal(error: unknown): HelperRefusal {
    const message = typeof error === "object" && error !== null ? (error as { message?: unknown }).message : null;
    if (message === "order_changed" || message === "offer_not_available" || message === "order_moved_on" || message === "order_has_offer") return message;
    return "other";
}
