"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/components/auth/auth-provider";
import { monthGoalKey, readMonthGoal, type MonthGoal } from "@/lib/goals/month-goal";
import { CACHE_PRESETS } from "@/lib/query-config";
import { supabase } from "@/lib/supabase";

/** The shop's goal for the month; null while it has none this person may see. */
export function useMonthGoal() {
    const { session, clientReady, tenantId } = useAuth();
    return useQuery({
        queryKey: monthGoalKey(tenantId),
        queryFn: () => {
            if (!tenantId) throw new Error("the month's goal was asked for without a shop");
            return readMonthGoal(supabase, tenantId);
        },
        enabled: !!session && clientReady && !!tenantId,
        staleTime: CACHE_PRESETS.STANDARD.staleTime,
    });
}

/** Sets the month's goal, or takes it away with null. The database lets only the shop's managers. */
export function useSetMonthGoal() {
    const { tenantId } = useAuth();
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: async (goal: MonthGoal | null) => {
            if (!tenantId) throw new Error("a goal was set without a shop");
            const goals = supabase.from("store_month_goals");
            const { error } = goal === null
                ? await goals.delete().eq("tenant_id", tenantId)
                : await goals.upsert({ tenant_id: tenantId, ...goal });
            if (error) throw error;
        },
        onSuccess: (_, goal) => queryClient.setQueryData(monthGoalKey(tenantId), goal),
    });
}
