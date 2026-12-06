"use client";

import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import { useAuth } from "@/components/auth/auth-provider";
import { fetchAllPages } from "@/lib/analytics/dashboard-order-facts";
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

type Pending = { resolve: (rows: OrderWhatsAppRows) => void; reject: (err: unknown) => void };

async function loadMany(tenantId: string, ids: string[]): Promise<Map<string, OrderWhatsAppRows>> {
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

/**
 * Gathers the cards that ask in the same moment (a screen of the list) into
 * one request, the way usePrimeCallCheck does.
 */
function createBatcher() {
    let queue = new Map<string, Pending[]>();
    let tenant: string | null = null;
    let timer: ReturnType<typeof setTimeout> | null = null;

    async function flush(tenantId: string, ids: string[], waiting: Map<string, Pending[]>) {
        try {
            const byOrder = await loadMany(tenantId, ids);
            for (const id of ids) for (const p of waiting.get(id) ?? []) p.resolve(byOrder.get(id) ?? EMPTY);
        } catch (err) {
            for (const id of ids) for (const p of waiting.get(id) ?? []) p.reject(err);
        }
    }

    function run() {
        timer = null;
        const waiting = queue;
        const tenantId = tenant;
        queue = new Map();
        if (!tenantId) return;
        const ids = [...waiting.keys()];
        for (let i = 0; i < ids.length; i += BATCH_MAX) void flush(tenantId, ids.slice(i, i + BATCH_MAX), waiting);
    }

    return (orderId: string, tenantId: string) =>
        new Promise<OrderWhatsAppRows>((resolve, reject) => {
            // A shop switch mid-batch: send what was asked for the old shop first.
            if (tenant !== null && tenant !== tenantId && queue.size > 0) run();
            tenant = tenantId;
            queue.set(orderId, [...(queue.get(orderId) ?? []), { resolve, reject }]);
            timer ??= setTimeout(run, 30);
        });
}

const load = createBatcher();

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
