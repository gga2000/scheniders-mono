import { db, rows } from "./backend";
import type { OrderRow } from "./orders";
import type { Shop } from "./shop";

interface OfferParts {
    reward_kind: "percent" | "amount" | "fixed_price" | "free_delivery" | "delivery_fee";
    reward_value?: number;
    product_ids?: string[];
    min_subtotal_iqd?: number;
    min_pieces?: number;
    is_active?: boolean;
    starts_at?: string;
    ends_at?: string;
}

/** An offer the shop already runs, saved by its owner under the same rules as the builder. On everything, unless products are named. */
export async function haveOffer(shop: Shop, parts: OfferParts): Promise<void> {
    await rows(
        shop.owner.api
            .from("offers")
            .insert({ tenant_id: shop.id, scope_kind: parts.product_ids ? "products" : "store", is_active: true, ...parts })
            .select("id"),
    );
}

interface Code {
    code: string;
    kind: "percent" | "fixed";
    value: number;
    min_subtotal_iqd?: number;
    once_per_phone?: boolean;
    max_uses?: number;
    ends_iso?: string;
}

/** Discount codes in the shop's published store settings, where the store editor keeps them, and the cart's code box switched on. */
export async function haveCodes(shop: Shop, codes: Code[]): Promise<void> {
    const saved: { store_config_v2: object } = await rows(db.from("tenants").select("store_config_v2").eq("id", shop.id).single());
    const config: { commerce?: object } = JSON.parse(JSON.stringify(saved.store_config_v2).replaceAll('"show_promo_input":false', '"show_promo_input":true'));
    const discounts = codes.map((code) => ({ enabled: true, ...code }));
    await rows(
        db
            .from("tenants")
            .update({ store_config_v2: { ...config, commerce: { ...config.commerce, discounts } } })
            .eq("id", shop.id)
            .select("id"),
    );
}

/** What each offer took off an order, as the offer results page counts it. */
export const savedByOffers = (order: OrderRow): Promise<{ kind: string; saved_iqd: number }[]> =>
    rows(db.from("order_offers").select("kind, saved_iqd").eq("order_id", order.id));
