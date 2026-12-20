"use client";

import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import { useAuth } from "@/components/auth/auth-provider";
import { orderKeys } from "@/hooks/use-orders-query";
import { baghdadDayStart } from "@/lib/analytics/dashboard-calculations";
import { fetchAllPages } from "@/lib/repositories/fetch-all-pages";
import { supabase } from "@/lib/supabase";
import { todayReturns } from "@/lib/returns/today";

const rowSchema = z.object({
    order_id: z.string(),
    reason: z.string(),
    created_at: z.string(),
    orders: z.object({
        order_id: z.string(),
        customer_name: z.string().nullable().transform((v) => v ?? ""),
    }),
});

/**
 * The returns taken in today (Baghdad day), read from the stock rows each
 * return and undo writes, so it holds whatever device or page took them in.
 * Keyed under the order lists, so every take-in and undo refreshes it.
 */
export function useReturnsToday(enabled: boolean) {
    const { session, clientReady, tenantId } = useAuth();
    return useQuery({
        queryKey: [...orderKeys.lists(), "returns-today", tenantId],
        enabled: enabled && !!session && clientReady && !!tenantId,
        staleTime: 30_000,
        queryFn: async () => {
            if (!tenantId) throw new Error("No active tenant");
            const since = baghdadDayStart().toISOString();
            const rows = await fetchAllPages<unknown>((from, to) =>
                supabase.from("inventory_ledger")
                    .select("order_id, reason, created_at, orders!inner(order_id, customer_name)")
                    .eq("tenant_id", tenantId)
                    .gte("created_at", since)
                    .or("reason.like.return:*,reason.like.undo_return:*")
                    .not("order_id", "is", null)
                    .order("id")
                    .range(from, to),
            );
            return todayReturns(z.array(rowSchema).parse(rows));
        },
    });
}
