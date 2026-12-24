"use client";

import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase";
import { ordersMadeFrom } from "@/lib/after-sale/source-children";
import { useAuth } from "@/components/auth/auth-provider";
import type { Order } from "@/types/order";

const COLUMNS = "id, order_id, status, price, delivery_fee, created_at";

export type LinkedReplacementOrder = Pick<Order, "id" | "order_id" | "status" | "price" | "delivery_fee" | "created_at">;

/**
 * The orders on the other side of a replacement link: for a replacement, the
 * order it replaces; for any other order, its replacements, newest first.
 */
export function useLinkedReplacements(order: Pick<Order, "id" | "is_replacement" | "is_return" | "original_order_id"> | null) {
    const { tenantId } = useAuth();
    const parentId = order?.is_replacement ? order.original_order_id ?? null : null;

    return useQuery({
        queryKey: ["linked-after-sale", "replacements", tenantId, order?.id, parentId],
        enabled: !!tenantId && !!order && !order.is_return && (!order.is_replacement || !!parentId),
        staleTime: 30 * 1000,
        queryFn: async (): Promise<LinkedReplacementOrder[]> => {
            if (!tenantId || !order) return [];
            const base = supabase
                .from("orders")
                .select(COLUMNS)
                .eq("tenant_id", tenantId)
                .is("deleted_at", null);
            const { data, error } = await (parentId
                ? base.eq("id", parentId)
                : base.eq("original_order_id", order.id).eq("is_replacement", true).order("created_at", { ascending: false }));
            if (error) throw error;
            return (data ?? []) as LinkedReplacementOrder[];
        },
    });
}

/** The swaps made of a swap: its piece went back and another went out. */
export function useSwappedAgain(order: Pick<Order, "id" | "is_replacement">) {
    const { tenantId } = useAuth();
    return useQuery({
        queryKey: ["linked-after-sale", "swapped-again", tenantId, order.id],
        enabled: !!tenantId && !!order.is_replacement,
        staleTime: 30 * 1000,
        queryFn: async (): Promise<LinkedReplacementOrder[]> => {
            if (!tenantId) return [];
            const ids = await ordersMadeFrom(tenantId, order.id);
            if (ids.length === 0) return [];
            const { data, error } = await supabase
                .from("orders")
                .select(COLUMNS)
                .eq("tenant_id", tenantId)
                .in("id", ids)
                .eq("is_replacement", true)
                .is("deleted_at", null)
                .order("created_at", { ascending: false });
            if (error) throw error;
            return (data ?? []) as LinkedReplacementOrder[];
        },
    });
}
