"use client";

import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/components/auth/auth-provider";
import { supabase } from "@/lib/supabase";
import { fetchAllPages } from "@/lib/repositories/fetch-all-pages";
import type { Database } from "@scheniders/supabase";
import { productKeys } from "@/hooks/use-products-query";

export interface ProductSales {
    /** Units sold on delivered orders, net of delivered refunds. */
    timesSold: number;
    /** IQD earned on delivered orders, net of delivered refunds. */
    totalRevenue: number;
    /** Revenue per delivered order that carried the product, whole IQD. */
    averageOrderValue: number;
    timesSold30d: number;
    revenue30d: number;
}

const EMPTY: ReadonlyMap<string, ProductSales> = new Map();

async function fetchProductSales(tenantId: string | null | undefined): Promise<ReadonlyMap<string, ProductSales>> {
    if (!tenantId) return EMPTY;
    // The API answers 1,000 rows at most: a shop with more products sold is read in pages.
    const rows = await fetchAllPages<Database["public"]["Functions"]["get_product_sales"]["Returns"][number]>((from, to) =>
        supabase.rpc("get_product_sales", { p_tenant_id: tenantId }).order("product_id").range(from, to),
    );
    const map = new Map<string, ProductSales>();
    for (const row of rows) {
        const totalRevenue = Number(row.revenue) || 0;
        const orders = Number(row.order_count) || 0;
        map.set(row.product_id, {
            timesSold: Number(row.units_sold) || 0,
            totalRevenue,
            averageOrderValue: orders > 0 ? Math.round(totalRevenue / orders) : 0,
            timesSold30d: Number(row.units_sold_30d) || 0,
            revenue30d: Number(row.revenue_30d) || 0,
        });
    }
    return map;
}

/** Shared query options, so a screen that must know whether sales loaded can read the same cache. */
export function productSalesQueryOptions(tenantId: string | null | undefined) {
    return {
        queryKey: [...productKeys.all, "sales", tenantId] as const,
        queryFn: () => fetchProductSales(tenantId),
        staleTime: 5 * 60 * 1000,
    };
}

/**
 * Per-product sales, folded in SQL by `get_product_sales(p_tenant_id)`.
 *
 * Lines are matched on their product_id, and only delivered orders count
 * (completed/delivered, minus delivered refunds) — the same rule the Customers
 * page uses for spend, so the two pages agree. Cancelled, rejected, no-answer
 * and in-flight orders are not sales. The RPC checks membership of the tenant.
 */
export function useProductSalesQuery(enabled = true): {
    sales: ReadonlyMap<string, ProductSales>;
    /** True once sales are in: a product missing from the map has sold nothing. */
    loaded: boolean;
    /** True when sales could not be loaded: callers show "—" and a retry, never zeros. */
    unavailable: boolean;
    retry: () => void;
} {
    const { session, clientReady, tenantId } = useAuth();
    const { data, isError, refetch } = useQuery({
        ...productSalesQueryOptions(tenantId),
        enabled: enabled && !!session && clientReady && !!tenantId,
    });
    return { sales: data ?? EMPTY, loaded: !!data, unavailable: isError && !data, retry: () => void refetch() };
}
