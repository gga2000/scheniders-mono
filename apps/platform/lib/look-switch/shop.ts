// =====================================================================
// A shop, as the change of its look reads and writes it (server only)
// =====================================================================
// Its two copies and what it wore before, and the few facts a look needs:
// its trade, its categories, whether it has reviews to show. The shop is
// always the session's own (requireRequestCaller): no function here takes one
// from a request.
// =====================================================================

import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { StoreConfigV2 } from "@scheniders/shared";
import { triedShopSlug } from "@scheniders/shared/look-shop";
import { resolvePreviewTokenSecret, signPreviewToken } from "@scheniders/shared/preview-token";
import type { Database, Json } from "@scheniders/supabase";
import { BUSINESS_TYPE_IDS, businessTypesOf, industryIdFor, packIdFor, type BusinessTypeId } from "@/lib/business-types";
import { env } from "@/lib/env";
import { SIGNUP_TEMPLATE_ID } from "@/lib/starter-store";
import { getStoreTemplate } from "@/lib/store-templates";
import { DEFAULT_PACK_ID } from "@/lib/store-templates/content-packs";
import { buildStorefrontUrl } from "@/lib/storefront-url";
import { FALLBACK_INDUSTRIES } from "@/lib/wizard-industry-types";
import type { LookChange, ShopCopies, ShopLooks } from "./change";
import type { ShopFacts } from "./switch-look";

type Db = SupabaseClient<Database>;

export interface Shop extends ShopLooks {
    slug: string;
    /** What it sells, its main trade first. */
    trades: BusinessTypeId[];
    /** The revision its copies were read at: a change made from them is
     *  refused once either moved. */
    syncRev: number;
}

/** The envelope the database itself asks of a store before it saves one. */
const wholeStore = z.looseObject({
    schema_version: z.literal(2),
    brand_kit: z.looseObject({ identity: z.looseObject({}) }),
    pages: z.array(z.unknown()),
    globals: z.looseObject({}),
});

function storeOf(value: Json | null): StoreConfigV2 | null {
    return wholeStore.safeParse(value).success ? (value as unknown as StoreConfigV2) : null;
}

/** The shop with its copies. Null when it is gone. */
export async function readShop(db: Db, tenantId: string): Promise<Shop | null> {
    const [tenant, kept] = await Promise.all([
        db
            .from("tenants")
            .select("slug, business_types, store_config_v2, store_config_v2_draft, store_config_sync_rev")
            .eq("id", tenantId)
            .maybeSingle(),
        db.from("store_looks").select("previous_live, previous_draft, changed_at").eq("tenant_id", tenantId).maybeSingle(),
    ]);
    if (tenant.error) throw new Error(`Store looks: shop read failed: ${tenant.error.message}`);
    if (kept.error) throw new Error(`Store looks: old look read failed: ${kept.error.message}`);
    if (!tenant.data) return null;

    const live = storeOf(tenant.data.store_config_v2);
    const draft = storeOf(tenant.data.store_config_v2_draft);
    const previous: ShopCopies | null = kept.data?.changed_at
        ? { live: storeOf(kept.data.previous_live), draft: storeOf(kept.data.previous_draft) }
        : null;
    return {
        slug: tenant.data.slug,
        trades: tradesOf(tenant.data.business_types, (draft ?? live)?.template?.pack_id),
        syncRev: tenant.data.store_config_sync_rev,
        live,
        draft,
        previous,
    };
}

/** What the shop said it sells. A shop older than that question sells what
 *  the words it opened with were written for. */
function tradesOf(businessTypes: readonly string[], packId: string | undefined): BusinessTypeId[] {
    const said = businessTypesOf(businessTypes).map((t) => t.id);
    if (said.length > 0 || !packId) return said;
    return BUSINESS_TYPE_IDS.filter((id) => packIdFor([id]) === packId).slice(0, 1);
}

export async function readFacts(db: Db, tenantId: string, shop: Shop): Promise<ShopFacts> {
    const [categories, reviews, offers] = await Promise.all([
        // As the store lists them (apps/storefront/lib/queries.ts readCategories).
        db
            .from("categories")
            .select("slug, name, image_url")
            .eq("tenant_id", tenantId)
            .eq("is_visible", true)
            .eq("status", "published")
            .in("scope", ["website", "both"])
            .order("display_order", { ascending: true }),
        db.from("product_reviews").select("id").eq("tenant_id", tenantId).eq("status", "approved").limit(1),
        db.from("post_purchase_offers").select("id").eq("tenant_id", tenantId).eq("is_active", true).limit(1),
    ]);
    for (const { error } of [categories, reviews, offers]) {
        if (error) throw new Error(`Store looks: shop facts read failed: ${error.message}`);
    }
    return {
        packId: packIdFor(shop.trades) ?? DEFAULT_PACK_ID,
        categories: categories.data ?? [],
        has: { reviews: (reviews.data ?? []).length > 0, afterOrderOffers: (offers.data ?? []).length > 0 },
    };
}

/** The look every plan opens: the one the first setup recommends for the
 *  shop's trade. */
export async function readFreeLook(db: Db, trades: readonly BusinessTypeId[]): Promise<string> {
    const { data, error } = await db.from("industries").select("id, name, name_ar, recommended_template_id").eq("is_active", true).order("sort_order", { ascending: true });
    if (error) throw new Error(`Store looks: trades read failed: ${error.message}`);
    const industries = data.length > 0 ? data : FALLBACK_INDUSTRIES;
    const industryId = industryIdFor(trades, industries);
    const look = industries.find((i) => i.id === industryId)?.recommended_template_id;
    return (look ? getStoreTemplate(look)?.id : undefined) ?? SIGNUP_TEMPLATE_ID;
}

/** The oldest product the store shows (its product page's own filter), as the
 *  store links it. */
export async function readProductPath(db: Db, tenantId: string): Promise<string | null> {
    const { data, error } = await db
        .from("products")
        .select("id, slug")
        .eq("tenant_id", tenantId)
        .eq("is_visible", true)
        .eq("status", "active")
        .eq("is_archived", false)
        .not("is_supply", "is", true)
        .order("created_at", { ascending: true })
        .limit(1)
        .maybeSingle();
    if (error) throw new Error(`Store looks: product read failed: ${error.message}`);
    return data ? `/products/${encodeURIComponent(data.slug || data.id)}` : null;
}

/** How long the link opens the shop for the browser that has it. */
const TRY_LINK_SECONDS = 12 * 60 * 60;
/** Long enough for a merchant who leaves the page open after choosing. */
const FRESH_LINK_SECONDS = 60 * 60;

/** A link to one of the store's own routes that lands on its front page, for
 *  the holder of the shop's key it carries. */
function keyedLink(slug: string, route: "/api/draft-view" | "/api/store-fresh", tenantId: string, seconds: number, hostname: string): string {
    const secret = resolvePreviewTokenSecret();
    if (!secret) throw new Error("Store looks: no preview token secret");
    const store = new URL(buildStorefrontUrl({ slug, rootDomain: env.NEXT_PUBLIC_STOREFRONT_ROOT_DOMAIN, hostname }));
    const link = new URL(route, store.origin);
    link.searchParams.set("tenant", slug);
    link.searchParams.set("token", signPreviewToken({ tenant_id: tenantId }, secret, seconds));
    link.searchParams.set("to", `${store.pathname.replace(/\/$/, "")}/`);
    return link.toString();
}

/** Opens the shop's "try-" address, for the holder of this link alone. */
export function triedShopUrl(shop: Pick<Shop, "slug">, tenantId: string, hostname: string): string {
    return keyedLink(triedShopSlug(shop.slug), "/api/draft-view", tenantId, TRY_LINK_SECONDS, hostname);
}

/** Opens the shop as its customers see it, right after a change: the store
 *  drops the copy it was serving first. */
export function freshShopUrl(shop: Pick<Shop, "slug">, tenantId: string, hostname: string): string {
    return keyedLink(shop.slug, "/api/store-fresh", tenantId, FRESH_LINK_SECONDS, hostname);
}

export async function saveTriedLook(db: Db, tenantId: string, lookId: string, config: StoreConfigV2): Promise<void> {
    const { error } = await db
        .from("store_looks")
        .upsert({ tenant_id: tenantId, tried_look: lookId, tried_config: config as unknown as Json, tried_at: new Date().toISOString() });
    if (error) throw new Error(`Store looks: saving the look being tried on failed: ${error.message}`);
}

/** The database's own answer to a change it refused. */
export interface RefusedChange {
    code?: string;
    message: string;
}

/** Writes a change as the merchant (their own token), so the database checks
 *  who asks. Null when it is written. */
export async function saveLookChange(asMerchant: SupabaseClient, tenantId: string, shop: Shop, change: LookChange, oldLabel: string): Promise<RefusedChange | null> {
    const { error } = await asMerchant.rpc("change_store_look", {
        p_tenant_id: tenantId,
        p_live: change.live,
        p_draft: change.draft,
        p_expected_sync_rev: shop.syncRev,
        p_old_label: oldLabel,
        p_keep_earlier: change.keepEarlier,
    });
    return error;
}
