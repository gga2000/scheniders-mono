"use client";

import { useQuery } from "@tanstack/react-query";
import type { PlanFeature } from "@scheniders/shared/plan-features";
import { useAuth } from "@/components/auth/auth-provider";
import { supabase } from "@/lib/supabase";
import { shieldImpactSchema } from "@/lib/shield/home";

/** The shop's own numbers an upgrade moment shows are always the last 30 days. */
export const GATE_NUMBER_DAYS = 30;

/** The tools whose upgrade moment has a number of the shop's own. */
const COUNTED = ["shield.report", "whatsapp.auto", "carts.recovery"] as const satisfies readonly PlanFeature[];
type CountedFeature = (typeof COUNTED)[number];

function isCounted(feature: PlanFeature | null): feature is CountedFeature {
    return feature !== null && (COUNTED as readonly string[]).includes(feature);
}

async function readCount(feature: CountedFeature, tenantId: string): Promise<number> {
    const to = new Date();
    const from = new Date(to.getTime() - GATE_NUMBER_DAYS * 86_400_000);
    if (feature === "shield.report") {
        // Red orders Shield flagged here (the colour every plan sees).
        const { data, error } = await supabase.rpc("shield_impact", { p_from: from.toISOString(), p_to: to.toISOString() });
        if (error) throw error;
        return data?.[0] ? shieldImpactSchema.parse(data[0]).flagged_decided : 0;
    }
    if (feature === "carts.recovery") {
        // Carts the storefront caught that never became an order.
        const { count, error } = await supabase
            .from("abandoned_carts")
            .select("id", { count: "exact", head: true })
            .eq("tenant_id", tenantId)
            .is("recovered_at", null)
            .gte("created_at", from.toISOString());
        if (error) throw error;
        return count ?? 0;
    }
    // whatsapp.auto: real orders the bot would have confirmed.
    const { count, error } = await supabase
        .from("orders")
        .select("id", { count: "exact", head: true })
        .eq("tenant_id", tenantId)
        .not("is_test", "is", true)
        .is("deleted_at", null)
        .gte("created_at", from.toISOString());
    if (error) throw error;
    return count ?? 0;
}

/**
 * The shop's own number for a locked tool's upgrade moment, read only while
 * that moment is on screen. Null when the tool has none, while it loads, or
 * when the read failed (the moment then shows without it).
 */
export function usePlanGateNumber(feature: PlanFeature | null, enabled: boolean): number | null {
    const { tenantId } = useAuth();
    const counted = isCounted(feature) ? feature : null;
    const query = useQuery({
        queryKey: ["plan-gate-number", tenantId, counted],
        enabled: enabled && !!tenantId && counted !== null,
        staleTime: 10 * 60_000,
        // `enabled` holds both; the guard is for the type alone.
        queryFn: () => (counted && tenantId ? readCount(counted, tenantId) : Promise.resolve(0)),
    });
    return query.data ?? null;
}
