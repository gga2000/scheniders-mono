"use client";

import { useQuery } from "@tanstack/react-query";
import { planSwitchesSchema, type PlanSwitches } from "@scheniders/shared/plan-features";
import { useAuth } from "@/components/auth/auth-provider";
import { useTenant } from "@/hooks/use-tenant";
import { supabase } from "@/lib/supabase";

/**
 * The shop's tool switches as the database decides them (public.my_plan_switches):
 * which tools the plan opens, the tools the shop is trying, and the lowest
 * plan that opens each tool. Ali moves tools between plans on the admin app's
 * plans page, so this, not the list in code, is what a screen follows.
 *
 * The key carries the shop's plan and status, so an upgrade, a trial that
 * ends or a pause reads the switches again at once.
 */
export function usePlanSwitches() {
    const { tenantId } = useAuth();
    const { data: tenant } = useTenant();
    return useQuery<PlanSwitches>({
        queryKey: ["plan-switches", tenantId, tenant?.plan ?? null, tenant?.status ?? null, tenant?.is_demo ?? null],
        enabled: !!tenantId && !!tenant,
        staleTime: 5 * 60_000,
        refetchOnWindowFocus: true,
        queryFn: async () => {
            const { data, error } = await supabase.rpc("my_plan_switches", { p_tenant_id: tenantId ?? "" });
            if (error) throw error;
            return planSwitchesSchema.parse(data);
        },
    });
}
