"use client";

import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/components/auth/auth-provider";
import { readShopRoad, shopRoadKey } from "@/lib/goals/shop-road";
import { CACHE_PRESETS } from "@/lib/query-config";
import { supabase } from "@/lib/supabase";

/** How far the shop's delivered orders have brought it. Only Home shows it, so only Home reads it. */
export function useShopRoad() {
    const { session, clientReady, tenantId } = useAuth();
    return useQuery({
        queryKey: shopRoadKey(tenantId),
        queryFn: () => {
            if (!tenantId) throw new Error("the shop's road was asked for without a shop");
            return readShopRoad(supabase, tenantId);
        },
        enabled: !!session && clientReady && !!tenantId,
        staleTime: CACHE_PRESETS.STANDARD.staleTime,
    });
}
