"use client";

import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/components/auth/auth-provider";
import { useSideReadsHeld } from "@/lib/first-load-hold";
import { supabase } from "@/lib/supabase";
import { productKeys } from "@/hooks/use-products-query";
import { buildStockToday } from "@/lib/orders/stock-today";

/**
 * What each product has left today, from `get_stock_today(p_tenant_id)`.
 * The RPC checks membership of the tenant. While the dialog is open it
 * refreshes every 30 seconds, so a confirm on another screen shows up.
 *
 * `live: false` reads once each time it is enabled and does not refresh on
 * its own, for a screen whose layout must not change while the merchant
 * types in it (the stock count reads it to know whether the shop keeps open
 * box).
 *
 * `staleTime` lets many readers share one read: every order card with two
 * lines or more asks for it, and a card scrolling into view must not start
 * a new read each time.
 */
export function useStockTodayQuery(enabled: boolean, { live = true, staleTime = 0 }: { live?: boolean; staleTime?: number } = {}) {
    const { session, clientReady, tenantId } = useAuth();
    const held = useSideReadsHeld();
    return useQuery({
        queryKey: [...productKeys.all, "stock-today", tenantId] as const,
        queryFn: async () => {
            if (!tenantId) return [];
            const { data, error } = await supabase.rpc("get_stock_today", { p_tenant_id: tenantId });
            if (error) throw error;
            return buildStockToday(data ?? []);
        },
        enabled: enabled && !!session && clientReady && !!tenantId && !held,
        staleTime,
        refetchInterval: enabled && live ? 30_000 : false,
        refetchOnWindowFocus: live,
        refetchOnReconnect: live,
    });
}
