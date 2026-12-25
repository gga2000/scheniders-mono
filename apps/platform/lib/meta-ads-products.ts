import { z } from "zod";
import { normalizeArabic, searchTokens, wordLikeness } from "@scheniders/shared";
import type { createSupabaseServiceClient } from "@/lib/supabase-server";
import { adLinksOf, sellsOf, type AdLinks } from "@/lib/ads-products";
import { graphCall, graphUrl, MetaAdsError } from "@/lib/meta-ads";

/**
 * Which of the shop's products its running Meta ads show, for the store's
 * «شفته بالإعلان؟» shelf. Meta never names a product. Four things can say it,
 * the surest first: what the merchant said the ad sells, the ad's own link to
 * a product page, what the people who came from the ad ordered most, and an
 * ad named like the product.
 */

type ServiceDb = ReturnType<typeof createSupabaseServiceClient>;

/** Most ads read, and most products written, per shop. */
const MAX_ADS = 50;
const MAX_PRODUCTS = 20;
/** Orders that may say what an ad sells. */
const ORDERS_WINDOW_DAYS = 30;
/** One order can be a coincidence. */
const MIN_ORDERS = 2;
/** An ad's name and a product's are the same word this far apart. */
const SAME_NAME = 0.75;

const activeAdsSchema = z.object({
    data: z.array(
        z.object({
            id: z.string().min(1),
            name: z.string().default(""),
            adset_id: z.string().optional(),
            campaign_id: z.string().optional(),
            // Kept whole: a link sits in a different place for each kind of ad.
            creative: z.unknown().optional(),
        }),
    ),
});

export interface ActiveAd {
    id: string;
    name: string;
    adsetId: string | null;
    campaignId: string | null;
    /** Every web address the ad's creative holds. */
    links: string[];
}

export interface AdOrder {
    /** What the order's ad link carried (utm_campaign, utm_id). */
    campaign: string | null;
    adId: string | null;
    productId: string;
}

export interface ShopProduct {
    id: string;
    slug: string | null;
    names: string[];
}

/** Every http address anywhere in `value`. */
export function linksIn(value: unknown): string[] {
    if (typeof value === "string") return /^https?:\/\//i.test(value) ? [value] : [];
    if (Array.isArray(value)) return value.flatMap(linksIn);
    if (typeof value === "object" && value !== null) return Object.values(value).flatMap(linksIn);
    return [];
}

/** The ads delivering now (read-only, needs `ads_read`). Throws MetaAdsError. */
export async function fetchActiveAds(params: { adAccountId: string; accessToken: string }): Promise<ActiveAd[]> {
    const body = await graphCall(
        graphUrl(
            `act_${params.adAccountId}/ads`,
            new URLSearchParams({
                fields: "id,name,adset_id,campaign_id,creative{object_story_spec,asset_feed_spec,link_url,object_url}",
                effective_status: JSON.stringify(["ACTIVE"]),
                limit: String(MAX_ADS),
            }),
        ),
        params.accessToken,
    );
    const parsed = activeAdsSchema.safeParse(body);
    if (!parsed.success) throw new MetaAdsError("Unexpected response from Meta API");
    return parsed.data.data.map((ad) => ({ id: ad.id, name: ad.name, adsetId: ad.adset_id ?? null, campaignId: ad.campaign_id ?? null, links: linksIn(ad.creative) }));
}

/** The product a store link opens: its slug or id after /products/. */
function productOfLink(link: string, products: readonly ShopProduct[]): string | null {
    let key: string | undefined;
    try {
        key = new URL(link).pathname.match(/\/products\/([^/]+)/)?.[1];
        key = key && decodeURIComponent(key);
    } catch {
        // Not an address we can read, so it names no product.
        return null;
    }
    return products.find((p) => p.id === key || (p.slug !== null && p.slug === key))?.id ?? null;
}

const sameText = (a: string | null, b: string): boolean => a !== null && normalizeAdName(a) === normalizeAdName(b);
/** Ads Manager adds invisible direction marks around Arabic names. */
const normalizeAdName = (name: string): string => normalizeArabic(name.replace(/\p{Cf}/gu, ""));

/** What the buyers this ad brought ordered most, when it is clear. */
function productOfOrders(ad: ActiveAd, orders: readonly AdOrder[]): string | null {
    const byName = ad.name ? orders.filter((o) => sameText(o.campaign, ad.name)) : [];
    const from = byName.length > 0 ? byName : orders.filter((o) => o.adId !== null && (o.adId === ad.id || o.adId === ad.adsetId));
    const counts = new Map<string, number>();
    for (const o of from) counts.set(o.productId, (counts.get(o.productId) ?? 0) + 1);
    const [first, second] = [...counts].sort((a, b) => b[1] - a[1]);
    if (!first || first[1] < MIN_ORDERS || first[1] === second?.[1]) return null;
    return first[0];
}

/** The one product whose name the ad's name holds. */
function productOfName(ad: ActiveAd, products: readonly ShopProduct[]): string | null {
    const words = searchTokens(normalizeAdName(ad.name).replace(/[-_|/]+/g, " "));
    const scored = products
        .map((p) => ({
            id: p.id,
            score: Math.max(
                0,
                ...p.names.map((name) => {
                    const tokens = searchTokens(name);
                    if (tokens.length === 0) return 0;
                    // Every word of the product's name has its like in the ad's.
                    return Math.min(...tokens.map((t) => Math.max(0, ...words.map((w) => wordLikeness(t, w)))));
                }),
            ),
        }))
        .filter((p) => p.score >= SAME_NAME)
        .sort((a, b) => b.score - a.score);
    if (scored.length === 0 || scored[0].score === scored[1]?.score) return null;
    return scored[0].id;
}

/**
 * The products the running ads show, the ad that spent most first. An ad no
 * rule can place is left out: a wrong product under «شفته بالإعلان؟» is worse
 * than none.
 */
export function matchAdProducts(params: {
    ads: readonly ActiveAd[];
    /** What the merchant said ads sell. */
    named: AdLinks;
    spendByAd: ReadonlyMap<string, number>;
    orders: readonly AdOrder[];
    products: readonly ShopProduct[];
}): string[] {
    const { ads, named, spendByAd, orders, products } = params;
    const known = new Set(products.map((p) => p.id));
    const found = [...ads]
        .sort((a, b) => (spendByAd.get(b.id) ?? 0) - (spendByAd.get(a.id) ?? 0))
        .flatMap((ad) => {
            const said = sellsOf({ id: ad.id, above: [ad.adsetId, ad.campaignId].filter((id) => id !== null), under: [] }, named);
            if (said.kind === "product") return [said.productId];
            // An ad of the whole store shows no one product.
            if (said.kind === "store") return [];
            const linked = ad.links.flatMap((l) => productOfLink(l, products) ?? []);
            if (linked.length > 0) return linked;
            const one = productOfOrders(ad, orders) ?? productOfName(ad, products);
            return one ? [one] : [];
        })
        .filter((id) => known.has(id));
    return [...new Set(found)].slice(0, MAX_PRODUCTS);
}

/** The money sync runs every 5 minutes; which product an ad shows does not
 *  change that often. */
const REFRESH_AFTER_MS = 30 * 60_000;

const attributionSchema = z.object({ campaign: z.string().optional(), adId: z.string().optional() });
const linesSchema = z.array(z.object({ product_id: z.string() }));

/** Rewrites the shop's row set of store_ad_products from its running ads. */
export async function syncAdProducts(
    db: ServiceDb,
    params: { tenantId: string; adAccountId: string; accessToken: string; now: Date },
): Promise<void> {
    const { tenantId, now } = params;
    const last = await db.from("store_ad_products").select("synced_at")
        .eq("tenant_id", tenantId).order("synced_at", { ascending: false }).limit(1).maybeSingle();
    if (last.error) throw new Error(last.error.message);
    if (last.data && now.getTime() - new Date(last.data.synced_at).getTime() < REFRESH_AFTER_MS) return;

    const ads = await fetchActiveAds(params);
    const day = (back: number): string => new Date(now.getTime() - back * 86_400_000).toISOString();

    let productIds: string[] = [];
    if (ads.length > 0) {
        const [products, orders, spend, named] = await Promise.all([
            db.from("products").select("id, slug, name, display_name")
                .eq("tenant_id", tenantId).eq("status", "active").eq("is_visible", true).eq("is_archived", false).limit(1000),
            db.from("orders").select("attribution, items")
                .eq("tenant_id", tenantId).not("attribution", "is", null).gte("created_at", day(ORDERS_WINDOW_DAYS))
                .order("created_at", { ascending: false }).limit(500),
            db.from("ad_insights_daily").select("ad_id, spend_usd")
                .eq("tenant_id", tenantId).in("ad_id", ads.map((a) => a.id)).gte("spend_date", day(7).slice(0, 10)),
            db.from("ad_products").select("meta_id, product_id")
                .eq("tenant_id", tenantId).in("meta_id", [...new Set(ads.flatMap((a) => [a.id, a.adsetId, a.campaignId]).filter((id) => id !== null))]),
        ]);
        const failed = products.error ?? orders.error ?? spend.error ?? named.error;
        if (failed) throw new Error(failed.message);

        const spendByAd = new Map<string, number>();
        for (const row of spend.data ?? []) spendByAd.set(row.ad_id, (spendByAd.get(row.ad_id) ?? 0) + Number(row.spend_usd));
        productIds = matchAdProducts({
            ads,
            named: adLinksOf(named.data ?? []),
            spendByAd,
            products: (products.data ?? []).map((p) => ({
                id: p.id,
                slug: p.slug,
                names: [p.name, p.display_name].filter((n): n is string => Boolean(n)),
            })),
            orders: (orders.data ?? []).flatMap((o) => {
                const from = attributionSchema.safeParse(o.attribution);
                const lines = linesSchema.safeParse(o.items);
                // The first line is what the ad sold; the rest was added in the store.
                if (!from.success || !lines.success || lines.data.length === 0) return [];
                return [{ campaign: from.data.campaign ?? null, adId: from.data.adId ?? null, productId: lines.data[0].product_id }];
            }),
        });
    }

    const syncedAt = now.toISOString();
    if (productIds.length > 0) {
        const { error } = await db.from("store_ad_products").upsert(
            productIds.map((product_id, position) => ({ tenant_id: tenantId, product_id, position, synced_at: syncedAt })),
            { onConflict: "tenant_id,product_id" },
        );
        if (error) throw new Error(error.message);
    }
    // What this run did not write is no longer in a running ad.
    const { error } = await db.from("store_ad_products").delete().eq("tenant_id", tenantId).lt("synced_at", syncedAt);
    if (error) throw new Error(error.message);
}
