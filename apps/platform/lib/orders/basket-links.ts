import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import {
    BASKET_LINK_DAYS,
    basketLinkPath,
    basketMark,
    basketMessage,
    basketOrderKey,
    basketPicturePath,
    basketPreview,
    basketSchema,
    checkBasket,
    makeBasketCode,
    type Basket,
    type CheckedBasket,
} from "@scheniders/shared/basket-link";
import type { LocaleCode } from "@scheniders/shared";
import type { Database, Json } from "@scheniders/supabase";
import { basketFromDraft, type BasketSourceProduct } from "@/lib/orders/basket-from-draft";
import type { SentBasket } from "@/lib/orders/basket-list";
import { parseCreateOrderDraft } from "@/lib/orders/create-order-draft";
import { loadStorefrontAddress } from "@/lib/storefront-address";

type Db = SupabaseClient<Database>;

const DAY_MS = 86_400_000;
/** WhatsApp reads the link as the chat opens, so the page and its picture are asked for first, but the team never waits longer than this. */
const WARM_MS = 2_500;

const PRODUCT_COLUMNS =
    "id, name, display_name, price, image_url, tag_color, is_archived, is_filler, is_supply, stock_quantity, reserved_quantity, open_box_quantity";
const VARIANT_COLUMNS = "id, product_id, name, price, image_url, is_enabled, stock_quantity, reserved_quantity, open_box_quantity";

export type BasketLinkResult =
    | { ok: true; basket: SentBasket }
    /** An order was already made with this form, or from this basket. */
    | { ok: false; reason: "ordered"; order: { id: string; number: string } | null }
    /** Not a basket (basketFromDraft), or none of it is left to sell. */
    | { ok: false; reason: "invalid" | "gone" };

interface Asked {
    tenantId: string;
    /** The basket's own id, made by the New order form. */
    id: string;
    /** Where the merchant app was asked, for the store's address. */
    host: string;
    now: number;
}

/** The shop's own products among these ids, and all their sizes and colours. */
async function loadProducts(db: Db, tenantId: string, ids: readonly string[]) {
    const productIds = [...new Set(ids)];
    const [products, variants] = await Promise.all([
        db.from("products").select(PRODUCT_COLUMNS).eq("tenant_id", tenantId).in("id", productIds),
        db.from("product_variants").select(VARIANT_COLUMNS).eq("tenant_id", tenantId).in("product_id", productIds),
    ]);
    if (products.error) throw new Error(`Basket: products read failed: ${products.error.message}`);
    if (variants.error) throw new Error(`Basket: variants read failed: ${variants.error.message}`);
    return { products: products.data satisfies BasketSourceProduct[], variants: variants.data };
}

/** The sorry credit on a number now: another order may have used it since the basket was sent. */
async function creditWaiting(db: Db, tenantId: string, phone: string): Promise<number> {
    const { data, error } = await db.rpc("customer_credit_left", { _tenant_id: tenantId, _phone: phone });
    if (error) throw new Error(`Basket: credit read failed: ${error.message}`);
    return data;
}

/** The order already made with this form's key, before or after it became a basket. */
async function orderMadeFrom(db: Db, tenantId: string, id: string) {
    const { data, error } = await db
        .from("orders")
        .select("id, order_id")
        .eq("tenant_id", tenantId)
        .in("idempotency_key", [id, basketOrderKey(id)])
        .limit(1)
        .maybeSingle();
    if (error) throw new Error(`Basket: order read failed: ${error.message}`);
    return data && { id: data.id, number: data.order_id };
}

interface Store {
    address: string;
    /** What a visitor without a language of their own reads, WhatsApp among them. */
    locale: LocaleCode;
}

const localeSchema = z.enum(["ar", "en", "ku"]).catch("ar");

async function loadStore(db: Db, tenantId: string, host: string): Promise<Store> {
    const [address, look] = await Promise.all([
        loadStorefrontAddress(db, tenantId, host),
        db.from("tenants").select("locale:store_config_v2->>default_locale").eq("id", tenantId).single(),
    ]);
    if (look.error) throw new Error(`Basket: shop read failed: ${look.error.message}`);
    return { address, locale: localeSchema.parse(look.data.locale) };
}

const linkEnds = (now: number) => new Date(now + BASKET_LINK_DAYS * DAY_MS).toISOString();

/** Asks for the page and its picture once, so both are ready when WhatsApp reads the link. A slow store never holds the chat back. */
async function warm(basket: SentBasket): Promise<void> {
    const signal = AbortSignal.timeout(WARM_MS);
    const asked = await Promise.allSettled([basket.url, basket.picture].map((url) => fetch(url, { signal, cache: "no-store" }).then((res) => res.arrayBuffer())));
    for (const answer of asked) if (answer.status === "rejected") console.warn("[basket-link] not warmed:", answer.reason);
}

/** The link as the team's card shows it: what its customer reads in the chat. */
function sentBasket(kind: "ready" | "waiting", store: Store, row: { id: string; code: string; expires_at: string }, basket: Basket, checked: CheckedBasket): SentBasket {
    const url = `${store.address}${basketLinkPath(row.code)}`;
    return {
        id: row.id,
        url,
        picture: `${store.address}${basketPicturePath(row.code, basketMark(checked))}`,
        ...basketPreview(checked, store.locale),
        message: basketMessage(kind, basket, url, store.locale),
        phone: basket.order.phone,
        customerName: basket.order.customer_name,
        expiresAt: row.expires_at,
    };
}

/**
 * Saves the New order form as the basket behind a link, or saves it again: the
 * same form keeps its link whatever was changed in it, and every send gives
 * the link three more days.
 */
export async function sendBasketLink(db: Db, { tenantId, id, host, now, userId, form, credit }: Asked & { userId: string; form: unknown; credit: number }): Promise<BasketLinkResult> {
    const draft = parseCreateOrderDraft(form);
    if (!draft) return { ok: false, reason: "invalid" };
    const [catalogue, order, store] = await Promise.all([
        loadProducts(db, tenantId, draft.form.items.flatMap((item) => item.product_id ?? [])),
        orderMadeFrom(db, tenantId, id),
        loadStore(db, tenantId, host),
    ]);
    if (order) return { ok: false, reason: "ordered", order };
    const basket = basketFromDraft(draft, credit, catalogue.products, catalogue.variants, now);
    if (!basket) return { ok: false, reason: "invalid" };

    const checked = checkBasket(basket, catalogue.products, catalogue.variants);
    const saved = {
        customer_name: basket.order.customer_name,
        phone: basket.order.phone,
        total: checked.total,
        basket: basket as Json,
        draft: draft satisfies object as Json,
        sent_at: new Date(now).toISOString(),
        expires_at: linkEnds(now),
    };
    // A basket not saved yet gets its row and its link; a taken id is this
    // form sent before, whose row takes the change unless it was ordered.
    const added = await db
        .from("basket_links")
        .insert({ id, tenant_id: tenantId, code: makeBasketCode(), created_by: userId, ...saved })
        .select("id, code, expires_at")
        .single();
    if (added.error && added.error.code !== "23505") throw new Error(`Basket: save failed: ${added.error.message}`);
    const kept = added.data
        ? added
        : await db
            .from("basket_links")
            .update(saved)
            .eq("id", id)
            .eq("tenant_id", tenantId)
            .is("ordered_at", null)
            .select("id, code, expires_at")
            .maybeSingle();
    if (kept.error) throw new Error(`Basket: change failed: ${kept.error.message}`);
    if (!kept.data) return { ok: false, reason: "ordered", order: await orderMadeFrom(db, tenantId, id) };

    const sent = sentBasket("ready", store, kept.data, basket, checked);
    await warm(sent);
    return { ok: true, basket: sent };
}

/** «ذكّره» and «جددها»: the same basket and link for three more days, at today's prices and stock. */
export async function renewBasketLink(db: Db, { tenantId, id, host, now }: Asked): Promise<BasketLinkResult> {
    const [row, store] = await Promise.all([
        db.from("basket_links").select("id, code, basket, ordered_at").eq("id", id).eq("tenant_id", tenantId).maybeSingle(),
        loadStore(db, tenantId, host),
    ]);
    if (row.error) throw new Error(`Basket: read failed: ${row.error.message}`);
    if (!row.data) return { ok: false, reason: "invalid" };
    if (row.data.ordered_at) return { ok: false, reason: "ordered", order: await orderMadeFrom(db, tenantId, id) };

    const basket = basketSchema.parse(row.data.basket);
    const { phone } = basket.order;
    const [catalogue, waiting] = await Promise.all([
        loadProducts(db, tenantId, basket.lines.map((line) => line.product_id)),
        phone && basket.credit > 0 ? creditWaiting(db, tenantId, phone) : 0,
    ]);
    const checked = checkBasket(basket, catalogue.products, catalogue.variants, waiting);
    if (checked.lines.every((line) => line.quantity === 0)) return { ok: false, reason: "gone" };

    const kept = await db
        .from("basket_links")
        .update({ total: checked.total, sent_at: new Date(now).toISOString(), expires_at: linkEnds(now) })
        .eq("id", id)
        .eq("tenant_id", tenantId)
        .is("ordered_at", null)
        .select("id, code, expires_at")
        .maybeSingle();
    if (kept.error) throw new Error(`Basket: renew failed: ${kept.error.message}`);
    if (!kept.data) return { ok: false, reason: "ordered", order: await orderMadeFrom(db, tenantId, id) };

    const sent = sentBasket("waiting", store, kept.data, basket, checked);
    await warm(sent);
    return { ok: true, basket: sent };
}
