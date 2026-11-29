"use client";

import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/components/auth/auth-provider";

/**
 * Whether the shop has ever had an order (any status, trash included).
 *
 * The orders list opens on «اليوم», so an empty list alone cannot tell a shop
 * with no orders yet from a quiet day: the first one must not be told to pick a
 * longer period. One indexed row, tenant-scoped; `undefined` while loading.
 */
export function useTenantHasOrders(): boolean | undefined {
    const { tenantId } = useAuth();
    const { data } = useQuery({
        queryKey: ["orders", "has-any", tenantId],
        queryFn: async () => {
            if (!tenantId) throw new Error("has-orders check requested without a tenant");
            const { data: rows, error } = await supabase
                .from("orders")
                .select("id")
                .eq("tenant_id", tenantId)
                .limit(1);
            if (error) throw error;
            return (rows?.length ?? 0) > 0;
        },
        enabled: !!tenantId,
        // Once a shop has an order it always has one; a "no" is re-checked on each visit.
        staleTime: (query) => (query.state.data === true ? Infinity : 0),
    });
    return data;
}
