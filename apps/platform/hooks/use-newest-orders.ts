"use client";

import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/components/auth/auth-provider";
import { useFinancialVisibility } from "@/components/providers/financial-visibility-provider";
import { countedOrders } from "@/hooks/use-dashboard-order-facts";
import { DASHBOARD_KEY } from "@/lib/analytics/dashboard-metrics-read";
import { mapOrderSchema, type MapOrder } from "@/lib/analytics/map-arrivals";
import { CACHE_PRESETS } from "@/lib/query-config";

/** Enough to say where the orders since the last look came from: a busy morning's worth. */
const HOW_MANY = 30;
/** An order can be dated ahead by hand and is not here yet; this much is only two clocks that differ. */
const CLOCKS_DIFFER_MS = 5 * 60_000;

/**
 * The newest orders Home counts, with the governorate each came from, for the
 * map that lights up as they arrive. Read only once the map is near the screen,
 * then refreshed with the rest of Home.
 */
export function useNewestOrders(wanted: boolean) {
    const { session, clientReady, tenantId } = useAuth();
    const { canReveal } = useFinancialVisibility();

    return useQuery<MapOrder[]>({
        queryKey: [...DASHBOARD_KEY, "newest-orders", tenantId, canReveal],
        queryFn: async () => {
            if (!tenantId) throw new Error("newest orders requested without a tenant");
            const columns = "id,created_at,customer_name,governorate_code,validated_governorate_code";
            const { data, error } = await countedOrders(tenantId, canReveal ? `${columns},price` : columns)
                .lte("created_at", new Date(Date.now() + CLOCKS_DIFFER_MS).toISOString())
                .order("created_at", { ascending: false })
                .limit(HOW_MANY);
            if (error) throw error;
            return mapOrderSchema.array().parse(data ?? []);
        },
        enabled: wanted && !!session && clientReady && !!tenantId,
        staleTime: CACHE_PRESETS.FREQUENT.staleTime,
        gcTime: CACHE_PRESETS.FREQUENT.gcTime,
        refetchOnWindowFocus: true,
        retry: 2,
    });
}
