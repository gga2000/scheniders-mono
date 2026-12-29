"use client";

import { useCallback } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { parseShopperRequest, type ShopperRequest } from "@scheniders/shared/order-page-schemas";
import { useAuth } from "@/components/auth/auth-provider";
import { orderKeys } from "@/hooks/use-orders-query";
import { supabase } from "@/lib/supabase";
import type { Order } from "@/types/order";

const rowSchema = z.object({
    id: z.string(),
    order_id: z.string(),
    kind: z.string(),
    details: z.unknown(),
    status: z.enum(["open", "done", "declined"]),
    reply: z.string().nullable(),
    created_at: z.string(),
});

export type ShopperRequestRow = ShopperRequest & Pick<z.infer<typeof rowSchema>, "id" | "order_id" | "status" | "reply" | "created_at">;

export const shopperRequestKeys = {
    all: (tenantId: string | null) => ["shopper-requests", tenantId] as const,
    order: (tenantId: string | null, orderId: string) => ["shopper-requests", tenantId, "order", orderId] as const,
    /** The shop's last weeks, for the order cards. */
    board: (tenantId: string | null) => ["shopper-requests", tenantId, "board"] as const,
};

export const shopperRequestSelect = "id, order_id, kind, details, status, reply, created_at";

/** Rows as read, without any this version of the app cannot name. */
export function toShopperRequests(rows: unknown): ShopperRequestRow[] {
    return z.array(rowSchema).parse(rows).flatMap(({ kind, details, ...row }) => {
        const request = parseShopperRequest(kind, details);
        return request ? [{ ...row, ...request }] : [];
    });
}

/** What the shopper asked for on this order, newest first. */
export function useShopperRequests(order: Pick<Order, "id" | "shopper_request">) {
    const { tenantId } = useAuth();
    return useQuery({
        queryKey: [...shopperRequestKeys.order(tenantId, order.id), order.shopper_request ?? null],
        enabled: !!tenantId,
        staleTime: 30_000,
        queryFn: async (): Promise<ShopperRequestRow[]> => {
            if (!tenantId) return [];
            const { data, error } = await supabase
                .from("order_shopper_requests")
                .select(shopperRequestSelect)
                .eq("tenant_id", tenantId)
                .eq("order_id", order.id)
                .order("created_at", { ascending: false });
            if (error) throw error;
            return toShopperRequests(data);
        },
    });
}

/** Answers one request; the shopper reads the answer on their page. False when someone else answered it first. */
export function useAnswerShopperRequest() {
    const { tenantId } = useAuth();
    const queryClient = useQueryClient();
    return useCallback(
        async (requestId: string, answer: { done: boolean; reply?: string; resultOrderId?: string }): Promise<boolean> => {
            const { data, error } = await supabase.rpc("resolve_shopper_request", {
                p_request_id: requestId,
                p_done: answer.done,
                ...(answer.reply ? { p_reply: answer.reply } : {}),
                ...(answer.resultOrderId ? { p_result_order_id: answer.resultOrderId } : {}),
            });
            if (error) throw error;
            await Promise.all([
                queryClient.invalidateQueries({ queryKey: shopperRequestKeys.all(tenantId) }),
                queryClient.invalidateQueries({ queryKey: orderKeys.lists() }),
            ]);
            return data === true;
        },
        [queryClient, tenantId],
    );
}
