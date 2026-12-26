"use client";

import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/hooks/use-auth";
import { ordersPerDayKey, readOrdersPerDay } from "@/lib/orders/per-day-read";

export type { OrdersPerDay } from "@/lib/orders/per-day-read";

/**
 * Orders placed on each Baghdad day of [from, to], for the ads page's before
 * and after and the week on a phone's Home. The orders date picker counts the
 * list instead (use-order-list-days.ts).
 */
export function useOrdersPerDay(from: string, to: string, enabled = true) {
    const { tenantId } = useAuth();
    return useQuery({
        queryKey: ordersPerDayKey(tenantId, from, to),
        queryFn: () => {
            if (!tenantId) throw new Error("orders per day requested without a tenant");
            return readOrdersPerDay(supabase, tenantId, from, to);
        },
        enabled: !!tenantId && enabled,
        staleTime: 60_000,
    });
}
