"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/components/auth/auth-provider";
import { billingLockKey, readBillingLock, type BillingLock } from "@/lib/frame-reads";

export type { BillingLock };

const payResultSchema = z.object({
    success: z.boolean(),
    outcome: z.string(),
    error: z.string().optional(),
});

export function useBillingLock(enabled = true) {
    const { tenantId } = useAuth();
    return useQuery<BillingLock>({
        queryKey: billingLockKey(tenantId),
        enabled: enabled && !!tenantId,
        // The lock starts when a date passes and ends the moment a payment
        // lands, so it is re-read on focus and every minute.
        staleTime: 30_000,
        refetchInterval: 60_000,
        refetchOnWindowFocus: true,
        queryFn: () => {
            if (!tenantId) throw new Error("No active tenant");
            return readBillingLock(supabase, tenantId);
        },
    });
}

/** Pay the locked month from the wallet (shop admins). Resolves to whether the shop is now unlocked. */
export function usePayBillingLock() {
    const { tenantId } = useAuth();
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: async () => {
            const { data, error } = await supabase.rpc("pay_billing_lock", { p_tenant_id: tenantId! });
            if (error) throw error;
            const result = payResultSchema.parse(data);
            return result.outcome === "renewed" || result.outcome === "plan_changed" || result.outcome === "not_locked";
        },
        onSettled: () => {
            queryClient.invalidateQueries({ queryKey: billingLockKey(tenantId) });
            queryClient.invalidateQueries({ queryKey: ["tenant", tenantId] });
            queryClient.invalidateQueries({ queryKey: ["wallet"] });
            queryClient.invalidateQueries({ queryKey: ["subscription"] });
        },
    });
}
