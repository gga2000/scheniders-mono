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
 */
export function useStockTodayQuery(enabled: boolean, { live = true }: { live?: boolean } = {}) {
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
        staleTime: 0,
        refetchInterval: enabled && live ? 30_000 : false,
        refetchOnWindowFocus: live,
        refetchOnReconnect: live,
    });
}
