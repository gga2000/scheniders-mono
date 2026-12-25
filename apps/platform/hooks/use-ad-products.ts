"use client";

import { useMemo } from "react";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/hooks/use-auth";
import { adLimitsSchema, adLinksOf, adProductsSchema, adsLowStockSchema, type AdLinks, type AdLowStock, type EndedOrders } from "@/lib/ads-products";
import { fetchAllPages } from "@/lib/repositories/fetch-all-pages";
import { supabase } from "@/lib/supabase";

const linksKey = (tenantId: string | null | undefined) => ["ad-products", "links", tenantId] as const;
const lowStockKey = (tenantId: string | null | undefined) => ["ad-products", "low-stock", tenantId] as const;

/** Which product each ad, ad set or campaign sells, as the merchant named it. */
export function useAdLinks() {
    const { tenantId } = useAuth();
    return useQuery({
        queryKey: linksKey(tenantId),
        enabled: !!tenantId,
        staleTime: 60_000,
        queryFn: async (): Promise<AdLinks> => {
            const rows = await fetchAllPages((from, to) =>
                supabase.from("ad_products").select("meta_id, product_id").eq("tenant_id", tenantId ?? "").order("meta_id").range(from, to),
            );
            return adLinksOf(adProductsSchema.parse(rows));
        },
    });
}

/** The most names link_ads takes at once. */
const LINKS_AT_ONCE = 200;

export type AdLinkChange = { id: string; sells: "product"; productId: string } | { id: string; sells: "store" | "nothing" };

/** Names what ads sell (link_ads): only in Fermi, nothing changes in Meta. */
export function useLinkAds() {
    const { tenantId } = useAuth();
    const qc = useQueryClient();
    return useMutation({
        mutationFn: async (changes: readonly AdLinkChange[]) => {
            const links = changes.map((c) => ({ id: c.id, sells: c.sells, product_id: c.sells === "product" ? c.productId : null }));
            for (let from = 0; from < links.length; from += LINKS_AT_ONCE) {
                const { error } = await supabase.rpc("link_ads", { p_tenant_id: tenantId ?? "", p_links: links.slice(from, from + LINKS_AT_ONCE) });
                if (error) throw error;
            }
        },
        // Also after a failure: the first names of a long list are saved.
        onSettled: () => {
            // The stock line on top of the page follows on its own time; the table waits for the names alone.
            void qc.invalidateQueries({ queryKey: lowStockKey(tenantId) });
            return qc.invalidateQueries({ queryKey: linksKey(tenantId) });
        },
    });
}

/** How the orders of these products ended, by product id; "" is the whole store. */
export function useProductAdLimits(productIds: readonly string[], enabled: boolean) {
    const { tenantId } = useAuth();
    const ids = useMemo(() => [...productIds].sort(), [productIds]);
    return useQuery({
        queryKey: ["ad-products", "limits", tenantId, ids] as const,
        enabled: enabled && !!tenantId,
        // Three months of ended orders barely move in ten minutes; a cost typed on another page does.
        staleTime: 10 * 60_000,
        refetchOnMount: "always",
        placeholderData: keepPreviousData,
        queryFn: async (): Promise<ReadonlyMap<string, EndedOrders>> => {
            const { data, error } = await supabase.rpc("product_ad_limits", { p_tenant_id: tenantId ?? "", p_product_ids: ids });
            if (error) throw error;
            return new Map(adLimitsSchema.parse(data).map((row) => [row.productId ?? "", row]));
        },
    });
}

/** Products whose ad is running with a few days of pieces left. */
export function useAdsLowStock(enabled: boolean) {
    const { tenantId } = useAuth();
    return useQuery({
        queryKey: lowStockKey(tenantId),
        enabled: enabled && !!tenantId,
        staleTime: 5 * 60_000,
        // Back from ordering more, or from the store's own switch.
        refetchOnMount: "always",
        queryFn: async (): Promise<AdLowStock[]> => {
            const { data, error } = await supabase.rpc("ads_low_stock", { p_tenant_id: tenantId ?? "" });
            if (error) throw error;
            return adsLowStockSchema.parse(data);
        },
    });
}
