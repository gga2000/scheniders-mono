"use client";

import { useCallback, useMemo } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/components/auth/auth-provider";
import { ORDER_PACK_COLUMNS, readOrderPacks, type OrderPack, type PackReason } from "@/lib/packing/order-packs";

export const ORDER_PACKS_KEY = ["order-packs"] as const;

// Ids go in the request URL; chunks keep each one well under the gateway's URL limit.
const ID_CHUNK = 150;

/**
 * The packing-station result of these orders, by order id (table order_packs).
 * Filtered to the current shop here, not left to RLS: a member of two shops
 * may read both. `live` re-reads every 15 seconds, so what a second packer
 * (or the paired phone on another computer) packs shows up.
 */
export function useOrderPacks(orderIds: readonly string[], { enabled = true, live = false }: { enabled?: boolean; live?: boolean } = {}) {
    const { tenantId } = useAuth();
    const ids = useMemo(() => [...new Set(orderIds)].sort(), [orderIds]);
    return useQuery({
        queryKey: [...ORDER_PACKS_KEY, tenantId, ids],
        enabled: enabled && tenantId !== null && ids.length > 0,
        staleTime: 10_000,
        refetchInterval: live ? 15_000 : false,
        queryFn: async (): Promise<Map<string, OrderPack>> => {
            if (!tenantId) return new Map();
            const parts: string[][] = [];
            for (let i = 0; i < ids.length; i += ID_CHUNK) parts.push(ids.slice(i, i + ID_CHUNK));
            const pages = await Promise.all(
                parts.map(async (part) => {
                    const { data, error } = await supabase.from("order_packs").select(ORDER_PACK_COLUMNS).eq("tenant_id", tenantId).in("order_id", part);
                    if (error) throw error;
                    return readOrderPacks(data ?? []);
                }),
            );
            return new Map(pages.flat().map((pack) => [pack.orderId, pack]));
        },
    });
}

export interface OrderPackActions {
    /** The parcel was checked and closed. */
    packed: (orderId: string, verified: "barcode" | "photo", wrongScans: number) => Promise<void>;
    /** The parcel was set aside, with the reason. */
    cannot: (orderId: string, reason: PackReason, note: string, wrongScans: number) => Promise<void>;
    /** Back to not checked; a row already gone is not an error. */
    undo: (orderId: string) => Promise<void>;
}

/** Writes one order's packing result, then refreshes every list that shows it. */
export function useOrderPackActions(): OrderPackActions {
    const { tenantId } = useAuth();
    const queryClient = useQueryClient();
    const refresh = useCallback(() => queryClient.invalidateQueries({ queryKey: ORDER_PACKS_KEY }), [queryClient]);
    const save = useCallback(
        async (args: { p_order_id: string; p_state: "packed" | "cannot"; p_verified: string | null; p_reason: string | null; p_note: string | null; p_wrong_scans: number }) => {
            if (!tenantId) throw new Error("No active tenant");
            const { error } = await supabase.rpc("save_order_pack", { ...args, p_tenant_id: tenantId });
            if (error) throw error;
            await refresh();
        },
        [tenantId, refresh],
    );
    return useMemo(
        () => ({
            packed: (orderId, verified, wrongScans) =>
                save({ p_order_id: orderId, p_state: "packed", p_verified: verified, p_reason: null, p_note: null, p_wrong_scans: wrongScans }),
            cannot: (orderId, reason, note, wrongScans) =>
                save({ p_order_id: orderId, p_state: "cannot", p_verified: null, p_reason: reason, p_note: note.trim() || null, p_wrong_scans: wrongScans }),
            undo: async (orderId) => {
                if (!tenantId) throw new Error("No active tenant");
                const { error } = await supabase.from("order_packs").delete().eq("tenant_id", tenantId).eq("order_id", orderId);
                if (error) throw error;
                await refresh();
            },
        }),
        [save, refresh, tenantId],
    );
}
