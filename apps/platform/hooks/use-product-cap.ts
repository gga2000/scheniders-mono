"use client";

import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/components/auth/auth-provider";
import { supabase } from "@/lib/supabase";
import { usePlanFeature } from "@/hooks/use-plan-feature";
import { usePlanLimitsList } from "@/hooks/use-billing";

export interface ProductCap {
    /** Live products: not archived, not supplies (what the database cap counts). */
    used: number;
    limit: number;
}

/** The live-product count's cache key: refreshed after an add, archive, restore or delete. */
export const productCapKey = (tenantId: string | null) => ["product-cap", tenantId] as const;

/** The share of the cap at which the meter turns amber. */
export const PRODUCT_CAP_WARN = 0.8;

/**
 * The shop's live products against its plan's cap (plan_limits.max_products,
 * enforced by trg_plan_product_cap). Null when the plan has no cap (Team and
 * up, and every trial) or until both are read.
 */
export function useProductCap(): ProductCap | null {
    const { tenantId } = useAuth();
    const { plan } = usePlanFeature("products.unlimited");
    const { data: plans } = usePlanLimitsList();
    const limit = plans?.find((p) => p.plan === plan)?.max_products ?? -1;
    const capped = limit >= 0;
    const used = useQuery({
        queryKey: productCapKey(tenantId),
        enabled: capped && !!tenantId,
        staleTime: 60_000,
        queryFn: async () => {
            const { count, error } = await supabase
                .from("products")
                .select("id", { count: "exact", head: true })
                .eq("tenant_id", tenantId ?? "")
                .eq("is_supply", false)
                .not("is_archived", "is", true);
            if (error) throw error;
            return count ?? 0;
        },
    });
    if (!capped || used.data === undefined) return null;
    return { used: used.data, limit };
}

/** True when a product save failed on the plan's cap (enforce_plan_product_cap). */
export function isProductCapError(error: unknown): boolean {
    return typeof error === "object" && error !== null && "message" in error && error.message === "plan_limit_products";
}
