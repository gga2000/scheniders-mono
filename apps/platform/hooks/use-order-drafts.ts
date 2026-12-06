"use client";

import { useCallback, useMemo } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/components/auth/auth-provider";
import { reportOrderError } from "@/lib/order-telemetry";
import type { CreateOrderDraft } from "@/lib/orders/create-order-draft";
import {
    ORDER_DRAFT_COLUMNS,
    ORDER_DRAFT_LIST_LIMIT,
    orderDraftsListedSince,
    readSavedOrderDrafts,
    type SavedOrderDraft,
} from "@/lib/orders/order-drafts";

export function orderDraftsQueryKey(tenantId: string | null) {
    return ["order-drafts", tenantId] as const;
}

/**
 * The shop's saved New orders, newest first (lib/orders/order-drafts.ts).
 * Filtered to the current shop here, not left to RLS: a member of two shops
 * may read both shops' drafts and must see only this one's.
 */
export function useOrderDrafts(enabled = true) {
    const { tenantId } = useAuth();
    return useQuery({
        queryKey: orderDraftsQueryKey(tenantId),
        enabled: enabled && tenantId !== null,
        staleTime: 30_000,
        queryFn: async (): Promise<SavedOrderDraft[]> => {
            if (!tenantId) return [];
            const { data, error } = await supabase
                .from("order_drafts")
                .select(ORDER_DRAFT_COLUMNS)
                .eq("tenant_id", tenantId)
                .gte("updated_at", orderDraftsListedSince(new Date()))
                .order("updated_at", { ascending: false })
                .limit(ORDER_DRAFT_LIST_LIMIT);
            if (error) throw error;
            const { drafts, unreadable } = readSavedOrderDrafts(data ?? []);
            if (unreadable > 0) {
                reportOrderError(new Error("Saved order drafts this release cannot read"), {
                    operation: "order-drafts-read",
                    tenantId,
                    extra: { unreadable },
                });
            }
            return drafts;
        },
    });
}

export interface OrderDraftActions {
    /** Adds the draft the first time and updates it after (save_order_draft); rejects when the database refuses. */
    save: (draft: CreateOrderDraft & { draftId: string }) => Promise<void>;
    /** Deletes the draft; a draft already gone is not an error. */
    remove: (draftId: string) => Promise<void>;
}

/** Writes to the shop's saved drafts, then refreshes the list. */
export function useOrderDraftActions(): OrderDraftActions {
    const { tenantId } = useAuth();
    const queryClient = useQueryClient();
    const refresh = useCallback(
        () => queryClient.invalidateQueries({ queryKey: orderDraftsQueryKey(tenantId) }),
        [queryClient, tenantId],
    );
    const save = useCallback(async (draft: CreateOrderDraft & { draftId: string }) => {
        if (!tenantId) throw new Error("No active tenant");
        const { error } = await supabase.rpc("save_order_draft", {
            p_id: draft.draftId,
            p_tenant_id: tenantId,
            p_draft: draft,
        });
        if (error) throw error;
        await refresh();
    }, [tenantId, refresh]);
    const remove = useCallback(async (draftId: string) => {
        if (!tenantId) throw new Error("No active tenant");
        const { error } = await supabase
            .from("order_drafts")
            .delete()
            .eq("tenant_id", tenantId)
            .eq("id", draftId);
        if (error) throw error;
        await refresh();
    }, [tenantId, refresh]);
    return useMemo(() => ({ save, remove }), [save, remove]);
}
