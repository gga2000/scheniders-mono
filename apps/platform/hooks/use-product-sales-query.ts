"use client";

import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/components/auth/auth-provider";
import { supabase } from "@/lib/supabase";
import { productSalesKey, readProductSales, salesByProduct, type ProductSales } from "@/lib/products/list-read";

const EMPTY: ReadonlyMap<string, ProductSales> = new Map();

/** Shared query options, so a screen that must know whether sales loaded can read the same cache. */
export function productSalesQueryOptions(tenantId: string | null | undefined) {
    return {
        queryKey: productSalesKey(tenantId),
        queryFn: () => (tenantId ? readProductSales(supabase, tenantId) : Promise.resolve([])),
        select: salesByProduct,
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
