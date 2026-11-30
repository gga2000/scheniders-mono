"use client";

import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/hooks/use-auth";
import { OrderListDaysSchema, type OrderListDays } from "@/lib/orders/list-days";

/**
 * The orders the list shows for each Baghdad day of [from, to], as
 * (day placed, day scheduled) pairs, for the date picker's bars and counts.
 * get_orders_list_days counts them by the list's own rule (archived orders
 * out, an order on the day it was placed and the day it was moved to,
 * returns and replacements in), so a day's number is the length of its list;
 * row security keeps it to the merchant's own shop.
 */
export function useOrderListDays(from: string, to: string, enabled = true) {
    const { tenantId } = useAuth();
    return useQuery({
        queryKey: ["order-list-days", tenantId, from, to],
        queryFn: async (): Promise<OrderListDays> => {
            if (!tenantId) throw new Error("order list days requested without a tenant");
            const { data, error } = await supabase.rpc("get_orders_list_days", { _tenant_id: tenantId, _from: from, _to: to });
            if (error) throw error;
            return OrderListDaysSchema.parse(data ?? []);
        },
        enabled: !!tenantId && enabled,
        staleTime: 60_000,
    });
}
