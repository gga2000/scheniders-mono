"use client";

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { unsplitOrderAction } from "@/app/actions/orders";
import { useAuth } from "@/components/auth/auth-provider";
import { useLanguage } from "@/hooks/use-language";
import { orderKeys } from "@/hooks/use-orders-query";
import { toast } from "@/hooks/use-toast";
import { freshAccessToken } from "@/lib/authed-fetch";
import { supabase } from "@/lib/supabase";
import type { Order } from "@/types/order";

/**
 * The split of this order that unsplit_order_atomic would still take back: not
 * undone, and its return order is as the split left it (still rejected, not in
 * the trash, not sent, no refund on it, nothing taken in at the returns desk).
 * Null when there is none.
 */
export async function fetchOpenSplit(tenantId: string, orderId: string): Promise<string | null> {
    const { data: log, error } = await supabase
        .from("order_split_log")
        .select("id, return_order_id")
        .eq("tenant_id", tenantId)
        .eq("original_order_id", orderId)
        .is("undone_at", null)
        .order("split_at", { ascending: false })
        .limit(1)
        .maybeSingle();
    if (error) throw error;
    if (!log) return null;

    const { data: child, error: childError } = await supabase
        .from("orders")
        .select("status, deleted_at, waseet_qr_id, refund_status")
        .eq("tenant_id", tenantId)
        .eq("id", log.return_order_id)
        .maybeSingle();
    if (childError) throw childError;
    const untouched = child !== null
        && child.status === "rejected"
        && !child.deleted_at
        && !child.waseet_qr_id
        && (child.refund_status ?? "none") === "none";
    if (!untouched) return null;

    // The desk's own moves of the returned half, newest first: a take-in that
    // was not undone since moved pieces that the undo would count again.
    const { data: moves, error: movesError } = await supabase
        .from("inventory_ledger")
        .select("reason, delta_stock, delta_open_box")
        .eq("tenant_id", tenantId)
        .eq("order_id", log.return_order_id)
        .or("reason.like.return:*,reason.like.undo_return:*")
        .order("created_at", { ascending: false });
    if (movesError) throw movesError;
    const lastUndo = moves.findIndex((m) => m.reason.startsWith("undo_return:"));
    const sinceUndo = lastUndo === -1 ? moves : moves.slice(0, lastUndo);
    const takenIn = sinceUndo.some((m) => m.delta_stock !== 0 || m.delta_open_box !== 0);
    return takenIn ? null : log.id;
}

/** Whether this order's split can still be undone, and the undo itself. */
export function useOpenSplit(order: Pick<Order, "id" | "is_return">, onUndone: () => void) {
    const { session, clientReady, tenantId } = useAuth();
    const { t } = useLanguage();
    const queryClient = useQueryClient();
    const [isUndoing, setIsUndoing] = useState(false);

    const { data: splitLogId = null } = useQuery({
        queryKey: [...orderKeys.lists(), "open-split", tenantId, order.id],
        queryFn: () => {
            if (!tenantId) throw new Error("No active tenant");
            return fetchOpenSplit(tenantId, order.id);
        },
        enabled: !!session && clientReady && !!tenantId && !order.is_return,
        staleTime: 30_000,
    });

    const undo = async () => {
        if (!splitLogId || isUndoing) return;
        setIsUndoing(true);
        try {
            const result = await unsplitOrderAction(splitLogId, await freshAccessToken());
            if (!result.success) {
                toast.error(t("orders.toast.splitUndoFailed"), result.error);
                return;
            }
            toast.success(t("orders.toast.splitUndone"), t("orders.toast.splitUndoneDesc"));
            onUndone();
        } catch (err) {
            toast.error(t("orders.toast.splitUndoFailed"), err instanceof Error ? err.message : undefined);
        } finally {
            setIsUndoing(false);
            await queryClient.invalidateQueries({ queryKey: orderKeys.lists() });
        }
    };

    return { canUndo: splitLogId !== null, isUndoing, undo };
}
