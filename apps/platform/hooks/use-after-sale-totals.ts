"use client";

import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/components/auth/auth-provider";
import type { Order } from "@/types/order";
import type { AfterSaleTotals } from "@/lib/after-sale/amount-bounds";

/**
 * What a refund or replacement order took back (credit) and sent out, from
 * after_sale_items, for the amount box in the order window. An order made
 * before those rows existed falls back to what the original order cost, the
 * same as the database guard does.
 */
export function useAfterSaleTotals(order: Pick<Order, "id" | "original_order_id" | "price" | "is_return" | "is_replacement">, enabled: boolean) {
    const { tenantId } = useAuth();
    return useQuery({
        queryKey: ["after-sale-totals", tenantId, order.id],
        enabled: enabled && !!tenantId && !!(order.is_return || order.is_replacement),
        staleTime: 30_000,
        queryFn: async (): Promise<AfterSaleTotals> => {
            if (!tenantId) throw new Error("No active tenant");
            const { data, error } = await supabase
                .from("after_sale_items")
                .select("direction, amount")
                .eq("tenant_id", tenantId)
                .eq("order_id", order.id);
            if (error) throw error;
            const rows = data ?? [];
            if (rows.length > 0) {
                const sum = (direction: string) =>
                    rows.filter((r) => r.direction === direction).reduce((s, r) => s + (Number(r.amount) || 0), 0);
                return { credit: sum("back"), outTotal: sum("out") };
            }
            if (!order.original_order_id) return { credit: Math.max(0, Math.round(-(Number(order.price) || 0))), outTotal: null };
            const { data: original, error: originalError } = await supabase
                .from("orders")
                .select("price")
                .eq("tenant_id", tenantId)
                .eq("id", order.original_order_id)
                .maybeSingle();
            if (originalError) throw originalError;
            return { credit: Math.max(0, Math.round(Number(original?.price) || 0)), outTotal: null };
        },
    });
}
