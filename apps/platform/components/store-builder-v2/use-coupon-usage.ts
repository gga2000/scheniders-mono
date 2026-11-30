"use client";

// =====================================================================
// useCouponUsage — how many times each discount code was used
// =====================================================================
// The uses live in `coupon_redemptions`, which no browser can read. The
// discounts screen asks coupon_usage_counts (members of the store only, like
// capi_token_status) for the counted uses per code: an order that ended
// cancelled or rejected before delivery, a deleted order and a test order
// give their use back, the same rule the checkout counts by.
// =====================================================================

import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import { supabase } from "@/lib/supabase";

/** Counted uses by code key (discountCodeKey); a code with none is absent. */
export type CouponUsage = Record<string, number>;

export const couponUsageQueryKey = (tenantId: string) => ["coupon-usage", tenantId] as const;

const usageRowsSchema = z.array(
    z.object({
        code_lower: z.string(),
        used: z.number().int().min(0),
    }),
);

async function fetchUsage(tenantId: string): Promise<CouponUsage> {
    const { data, error } = await supabase.rpc("coupon_usage_counts", { p_tenant_id: tenantId });
    if (error) throw error;
    const out: CouponUsage = {};
    for (const row of usageRowsSchema.parse(data ?? [])) out[row.code_lower] = row.used;
    return out;
}

export function useCouponUsage(tenantId: string) {
    return useQuery({
        queryKey: couponUsageQueryKey(tenantId),
        queryFn: () => fetchUsage(tenantId),
        staleTime: 60_000,
    });
}
