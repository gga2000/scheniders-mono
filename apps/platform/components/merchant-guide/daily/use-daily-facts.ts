"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import type { GovernorateShippingConfig } from "@scheniders/shared";
import { PRODUCTS_GOAL, type DailyStep } from "@/lib/merchant-guide/daily";
import { shippingModeOf } from "@/lib/shipping-mode";
import { supabase } from "@/lib/supabase";

export interface DailyShop {
    /** Live, priced products with a photo, up to the goal, and their photos for the card. */
    products: number;
    photos: readonly string[];
    /** Customers are charged prices this shop chose, not the platform's default fee. */
    pricesSet: boolean;
    /** New orders reach this person: a browser signed up for pop-ups, or a phone with the Fermi app. */
    rings: boolean;
}

const photosSchema = z.array(z.object({ image_url: z.string().nullable() }));
const rateSchema = z.object({ fee_iqd: z.number(), free_threshold_iqd: z.number().optional() });
/** Only what says whether prices were set; anything unreadable counts as not set yet. */
const shippingSchema = z
    .object({ default_rate: rateSchema.optional(), rates: z.record(z.string(), rateSchema).optional() })
    .nullable()
    .catch(null);

async function readProducts(tenantId: string): Promise<Pick<DailyShop, "products" | "photos">> {
    const { data, error } = await supabase
        .from("products")
        .select("image_url")
        .eq("tenant_id", tenantId)
        .eq("status", "active")
        .eq("is_visible", true)
        .eq("is_supply", false)
        .gt("price", 0)
        .not("image_url", "is", null)
        .neq("image_url", "")
        .order("created_at", { ascending: true })
        .limit(PRODUCTS_GOAL);
    if (error) throw error;
    const photos = photosSchema.parse(data).map((row) => row.image_url ?? "");
    return { products: photos.length, photos };
}

async function readPricesSet(tenantId: string): Promise<boolean> {
    // What shoppers are charged is the published store, not the draft.
    const { data, error } = await supabase.from("tenants").select("shipping:store_config_v2->commerce->shipping").eq("id", tenantId).single();
    if (error) throw error;
    const shipping: GovernorateShippingConfig | null = shippingSchema.parse(data.shipping ?? null);
    return shippingModeOf(shipping ?? undefined) !== "unset";
}

async function readRings(tenantId: string, userId: string): Promise<boolean> {
    const [browsers, phones] = await Promise.all([
        supabase.from("chat_push_subscriptions").select("id", { count: "exact", head: true }).eq("tenant_id", tenantId).eq("user_id", userId),
        // Row security already keeps this to the person's own phones.
        supabase.from("app_devices").select("id", { count: "exact", head: true }).eq("tenant_id", tenantId).eq("alerts_on", true),
    ]);
    if (browsers.error) throw browsers.error;
    if (phones.error) throw phones.error;
    return (browsers.count ?? 0) + (phones.count ?? 0) > 0;
}

export function dailyShopKey(tenantId: string) {
    return ["merchant-guide-daily-shop", tenantId] as const;
}

/**
 * The parts of the shop the daily steps are checked against. Only the steps
 * still open are read (`open`), so a shop that is through them asks nothing.
 * Read again on every page change: a product saved or a price published
 * takes the merchant to another page.
 */
export function useDailyShop(tenantId: string | null, userId: string | null, open: ReadonlySet<DailyStep> | null) {
    const pathname = usePathname();
    const queryClient = useQueryClient();
    const wants = { products: !!open?.has("products"), prices: !!open?.has("delivery"), rings: !!open?.has("ring") };
    const enabled = !!tenantId && !!userId && (wants.products || wants.prices || wants.rings);

    const query = useQuery({
        queryKey: [...dailyShopKey(tenantId ?? ""), userId, wants.products, wants.prices, wants.rings],
        queryFn: async (): Promise<DailyShop> => {
            if (!tenantId || !userId) throw new Error("daily steps: the store is not known yet");
            const [products, pricesSet, rings] = await Promise.all([
                wants.products ? readProducts(tenantId) : { products: 0, photos: [] },
                wants.prices ? readPricesSet(tenantId) : false,
                wants.rings ? readRings(tenantId, userId) : false,
            ]);
            return { ...products, pricesSet, rings };
        },
        enabled,
        // Fewer open steps is a new question, answered from the last one meanwhile.
        placeholderData: (previous) => previous,
        refetchOnWindowFocus: true,
    });

    const readOn = useRef(pathname);
    useEffect(() => {
        // The first page's read is the query's own.
        if (readOn.current === pathname) return;
        readOn.current = pathname;
        if (enabled && tenantId) void queryClient.invalidateQueries({ queryKey: dailyShopKey(tenantId) });
    }, [enabled, tenantId, pathname, queryClient]);

    return { shop: query.data, loading: enabled && query.isPending };
}
