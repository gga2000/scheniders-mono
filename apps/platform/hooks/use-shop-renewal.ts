"use client";

import { useMutation } from "@tanstack/react-query";
import { z } from "zod";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/components/auth/auth-provider";
import { useRefreshBilling } from "@/hooks/use-plan-change";

/** Why a shop stops its renewal, as set_shop_renewal (20261224190000) takes it. */
export const RENEWAL_STOP_REASONS = ["no_orders", "price", "too_hard", "closing", "other"] as const;
export type RenewalStopReason = (typeof RENEWAL_STOP_REASONS)[number];

export const renewalResultSchema = z.discriminatedUnion("success", [
    z.object({ success: z.literal(true), on: z.boolean(), period_end: z.string() }),
    z.object({ success: z.literal(false), error: z.string() }),
]);

/** Turns the shop's monthly renewal on, or off with its reason if it gave one. Safe to send twice: the second changes nothing. */
export function useSetRenewal() {
    const { tenantId } = useAuth();
    const refresh = useRefreshBilling();
    return useMutation({
        mutationFn: async (next: { on: true } | { on: false; reason: RenewalStopReason | null }) => {
            if (!tenantId) throw new Error("no store");
            const { data, error } = await supabase.rpc("set_shop_renewal", {
                p_tenant_id: tenantId,
                p_on: next.on,
                p_reason: next.on ? null : next.reason,
            });
            if (error) throw error;
            return renewalResultSchema.parse(data);
        },
        onSuccess: refresh,
    });
}
