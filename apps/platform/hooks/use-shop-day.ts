"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/components/auth/auth-provider";
import { readShopDay, shopDayKey, type ShopDay } from "@/lib/goals/shop-day";
import { skipGoalAlreadyMet } from "@/lib/goals/wins";
import { CACHE_PRESETS } from "@/lib/query-config";

/** The shop's day so far. A new order refreshes it (use-new-order-alerts.ts). */
export function useShopDay() {
    const { session, clientReady, tenantId } = useAuth();
    return useQuery({
        queryKey: shopDayKey(tenantId),
        queryFn: () => {
            if (!tenantId) throw new Error("the shop's day was asked for without a shop");
            return readShopDay(supabase, tenantId);
        },
        enabled: !!session && clientReady && !!tenantId,
        staleTime: CACHE_PRESETS.FREQUENT.staleTime,
        refetchOnWindowFocus: true,
    });
}

/** Sets the shop's daily goal, or takes it away with null. The database lets only the shop's managers. */
export function useSetDailyGoal() {
    const { tenantId } = useAuth();
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: async (goal: number | null) => {
            if (!tenantId) throw new Error("a goal was set without a shop");
            const goals = supabase.from("store_goals");
            const { error } = goal === null
                ? await goals.delete().eq("tenant_id", tenantId)
                : await goals.upsert({ tenant_id: tenantId, daily_orders: goal });
            if (error) throw error;
        },
        onSuccess: async (_, goal) => {
            const day = queryClient.getQueryData<ShopDay>(shopDayKey(tenantId));
            if (tenantId && day && goal !== null) skipGoalAlreadyMet(tenantId, day, goal);
            await queryClient.invalidateQueries({ queryKey: shopDayKey(tenantId) });
        },
    });
}
