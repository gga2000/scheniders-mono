"use client";

import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import { useAuth } from "@/components/auth/auth-provider";
import { fetchAllPages } from "@/lib/analytics/dashboard-order-facts";
import { createBatchedAsk } from "@/lib/batch-asks";
import { supabase } from "@/lib/supabase";
import {
    WA_LOG_SELECT,
    statusChangeRowSchema,
    waLogRowSchema,
    type StatusChangeRow,
    type WaLogRow,
} from "@/lib/orders/whatsapp-steps";
import type { Order } from "@/types/order";

export interface OrderWhatsAppRows {
    rows: WaLogRow[];
    changes: StatusChangeRow[];
}

/** Orders per request: a screen of cards is one or two requests, each well under the URL limit. */
const BATCH_MAX = 60;
const PAGE = 1000;
const EMPTY: OrderWhatsAppRows = { rows: [], changes: [] };

const logRows = z.array(waLogRowSchema);
const changeRows = z.array(statusChangeRowSchema);

async function loadMany(ids: string[], tenantId: string): Promise<Map<string, OrderWhatsAppRows>> {
    // Tenant-scoped on top of RLS: a member of two shops must never see the
    // other shop's messages on this one's cards.
    const [rows, changes] = await Promise.all([
        fetchAllPages(async (from, to) => {
            const { data, error } = await supabase
                .from("whatsapp_logs")
                .select(WA_LOG_SELECT)
                .eq("tenant_id", tenantId)
                .in("order_uuid", ids)
                .order("created_at", { ascending: true })
                .order("id", { ascending: true })
                .range(from, to);
            if (error) throw new Error(error.message);
            return logRows.parse(data ?? []);
        }, PAGE),
        fetchAllPages(async (from, to) => {
            const { data, error } = await supabase
                .from("order_status_history")
                .select("order_id, from_status, to_status, changed_by, changed_at")
                .eq("tenant_id", tenantId)
                .in("order_id", ids)
                .in("to_status", ["confirmed", "cancelled"])
                .order("changed_at", { ascending: true })
                .order("id", { ascending: true })
                .range(from, to);
            if (error) throw new Error(error.message);
            return changeRows.parse(data ?? []);
        }, PAGE),
    ]);

    const byOrder = new Map<string, OrderWhatsAppRows>(ids.map((id) => [id, { rows: [], changes: [] }]));
    for (const r of rows) byOrder.get(r.order_uuid)?.rows.push(r);
    for (const c of changes) byOrder.get(c.order_id)?.changes.push(c);
    return byOrder;
}

const load = createBatchedAsk({ max: BATCH_MAX, missing: EMPTY, load: loadMany });

/** Orders whose next WhatsApp step can still change on its own (a receipt, a scheduled send). */
const LIVE_STATUSES: ReadonlySet<string> = new Set(["new", "contacted"]);

/**
 * The order's WhatsApp messages and answers, for the card's strip. Keyed by the
 * order's version, so a confirm, a cancel or a follow-up send (which all write
 * the order) loads again at once; while the order still waits, it also checks
 * every minute for receipts, which do not touch the order.
 */
export function useOrderWhatsApp(order: Pick<Order, "id" | "status" | "version">) {
    const { tenantId } = useAuth();
    const live = LIVE_STATUSES.has(order.status);
    return useQuery({
        queryKey: ["order-whatsapp", tenantId, order.id, order.version ?? 0, order.status],
        enabled: !!tenantId,
        staleTime: 30_000,
        refetchInterval: live ? 60_000 : false,
        placeholderData: (previous) => previous,
        queryFn: () => {
            if (!tenantId) throw new Error("No shop open");
            return load(order.id, tenantId);
        },
    });
}
