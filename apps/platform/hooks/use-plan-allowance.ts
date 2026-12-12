"use client";

import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import { PLAN_ALLOWANCES, type PlanAllowanceKind } from "@scheniders/shared/plan-features";
import { useAuth } from "@/components/auth/auth-provider";
import { usePlanFeature } from "@/hooks/use-plan-feature";
import { supabase } from "@/lib/supabase";

export interface PlanAllowance {
    used: number;
    limit: number;
}

const AllowanceSchema = z.object({ used: z.number(), limit: z.number().nullable() });

/** The allowance's cache key: refreshed after each photo read or statement import. */
export const planAllowanceKey = (tenantId: string | null, kind: PlanAllowanceKind) => ["plan-allowance", tenantId, kind] as const;

/** The share of the month at which the photo button starts counting down. */
export const PLAN_ALLOWANCE_WARN = 0.8;

/**
 * What the shop used this Baghdad month of a monthly allowance and its plan's
 * limit (public.plan_allowance). Null when the plan has none (Team and up,
 * and every trial), or until it is read.
 */
export function usePlanAllowance(kind: PlanAllowanceKind): PlanAllowance | null {
    const { tenantId } = useAuth();
    const { allowed } = usePlanFeature(PLAN_ALLOWANCES[kind]);
    const query = useQuery({
        queryKey: planAllowanceKey(tenantId, kind),
        enabled: !allowed && !!tenantId,
        staleTime: 60_000,
        queryFn: async () => {
            const { data, error } = await supabase.rpc("plan_allowance", { p_tenant_id: tenantId ?? "", p_kind: kind });
            if (error) throw error;
            return AllowanceSchema.parse(data);
        },
    });
    if (allowed || !query.data || query.data.limit === null) return null;
    return { used: query.data.used, limit: query.data.limit };
}

/** True when the month is used up. */
export function allowanceFull(allowance: PlanAllowance | null): boolean {
    return allowance !== null && allowance.used >= allowance.limit;
}

/** True from 80% of the month on, the moment the count shows. */
export function allowanceNear(allowance: PlanAllowance | null): boolean {
    return allowance !== null && allowance.used >= allowance.limit * PLAN_ALLOWANCE_WARN;
}
