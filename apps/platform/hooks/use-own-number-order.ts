"use client";

import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/components/auth/auth-provider";
import { supabase } from "@/lib/supabase";

/**
 * Whether a store's test order came from the shop's own number (the checkout
 * writes that beside the test mark). List rows do not carry why an order is a
 * test, and such orders are rare, so the one that needs it asks.
 */
export function useOwnNumberOrder(orderId: string): boolean {
    const { tenantId } = useAuth();
    const { data } = useQuery({
        queryKey: ["order-own-number", tenantId, orderId],
        enabled: !!tenantId,
        staleTime: Infinity,
        queryFn: async (): Promise<boolean> => {
            if (!tenantId) return false;
            const { data: row, error } = await supabase
                .from("orders")
                .select("own_number:risk_metadata->own_number")
                .eq("tenant_id", tenantId)
                .eq("id", orderId)
                .maybeSingle();
            if (error) throw error;
            return row?.own_number === true;
        },
    });
    return data === true;
}
