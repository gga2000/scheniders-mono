"use client";

import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/components/auth/auth-provider";
import { supabase } from "@/lib/supabase";
import { chargesDeliveryNormally, DELIVERY_HABIT_SAMPLE } from "@/lib/orders/delivery-note";

/**
 * Whether this shop normally charges delivery on top of the items, read from
 * its latest delivery orders (lib/orders/delivery-note). The order cards use it
 * to decide whether an order without a fee is worth a «توصيل مجاني» line.
 * False while loading or when the read fails: the line is a hint, never a gate.
 */
export function useShopChargesDelivery(): boolean {
    const { tenantId } = useAuth();
    const { data } = useQuery({
        queryKey: ["shop-delivery-habit", tenantId],
        enabled: !!tenantId,
        staleTime: 10 * 60_000,
        queryFn: async (): Promise<boolean> => {
            if (!tenantId) return false;
            // Shop and take-away orders deliver nothing, refunds and test orders
            // say nothing about what customers are charged, and an abandoned
            // cart is not an order yet.
            const { data: rows, error } = await supabase
                .from("orders")
                .select("delivery_fee")
                .eq("tenant_id", tenantId)
                .is("deleted_at", null)
                .not("is_return", "is", true)
                .not("is_shop_order", "is", true)
                .not("is_test", "is", true)
                .neq("status", "pending_checkout")
                .order("created_at", { ascending: false })
                .limit(DELIVERY_HABIT_SAMPLE);
            if (error) throw error;
            return chargesDeliveryNormally((rows ?? []).map((row) => row.delivery_fee));
        },
    });
    return data ?? false;
}
