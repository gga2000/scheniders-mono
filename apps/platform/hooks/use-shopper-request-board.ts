"use client";

import { useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/components/auth/auth-provider";
import { shopperRequestSelect, shopperRequestKeys, toShopperRequests, type ShopperRequestRow } from "@/hooks/use-shopper-requests";
import { supabase } from "@/lib/supabase";
import type { Order } from "@/types/order";

const DAYS = 30;
const MAX_ROWS = 200;
const NONE: readonly ShopperRequestRow[] = [];

/**
 * What the shopper asked on this order, newest first, for the order cards. One
 * read of the shop's last weeks serves every card on the page; a request older
 * than that still shows on its card by its kind (`orders.shopper_request`).
 */
export function useCardShopperRequests(order: Pick<Order, "id" | "shopper_request">): readonly ShopperRequestRow[] {
    const { tenantId } = useAuth();
    const { data, refetch } = useQuery({
        queryKey: shopperRequestKeys.board(tenantId),
        enabled: !!tenantId,
        staleTime: 60_000,
        queryFn: async (): Promise<ReadonlyMap<string, ShopperRequestRow[]>> => {
            const byOrder = new Map<string, ShopperRequestRow[]>();
            if (!tenantId) return byOrder;
            const { data: rows, error } = await supabase
                .from("order_shopper_requests")
                .select(shopperRequestSelect)
                .eq("tenant_id", tenantId)
                .gte("created_at", new Date(Date.now() - DAYS * 86_400_000).toISOString())
                .order("created_at", { ascending: false })
                .limit(MAX_ROWS);
            if (error) throw error;
            for (const row of toShopperRequests(rows)) byOrder.set(row.order_id, [...(byOrder.get(row.order_id) ?? []), row]);
            return byOrder;
        },
    });
    const rows = data?.get(order.id) ?? NONE;
    // The order arrives live, this list does not: read again once when the two
    // disagree about whether something is waiting.
    const behind = data !== undefined && !!order.shopper_request !== rows.some((r) => r.status === "open");
    useEffect(() => {
        if (behind) void refetch({ cancelRefetch: false });
    }, [behind, refetch]);
    return rows;
}
