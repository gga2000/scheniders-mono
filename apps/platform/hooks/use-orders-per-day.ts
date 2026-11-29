"use client";

import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/hooks/use-auth";

/** `{ "2026-11-29": 12, ... }`: days with no orders are left out. */
const ordersPerDaySchema = z.record(z.string().regex(/^\d{4}-\d{2}-\d{2}$/), z.number().int().nonnegative());

export type OrdersPerDay = z.infer<typeof ordersPerDaySchema>;

/**
 * Orders placed on each Baghdad day of [from, to], for the ads page's before
 * and after. get_orders_per_day counts them the way the analytics bar's
 * «الطلبات» does, so the two never disagree; row security keeps it to the
 * merchant's own shop. The orders date picker counts the list instead
 * (use-order-list-days.ts).
 */
export function useOrdersPerDay(from: string, to: string, enabled = true) {
    const { tenantId } = useAuth();
    return useQuery({
        queryKey: ["orders-per-day", tenantId, from, to],
        queryFn: async (): Promise<OrdersPerDay> => {
            if (!tenantId) throw new Error("orders per day requested without a tenant");
            const { data, error } = await supabase.rpc("get_orders_per_day", { _tenant_id: tenantId, _from: from, _to: to });
            if (error) throw error;
            return ordersPerDaySchema.parse(data ?? {});
        },
        enabled: !!tenantId && enabled,
        staleTime: 60_000,
    });
}
