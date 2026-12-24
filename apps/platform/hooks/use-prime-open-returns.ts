"use client";

import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import { useAuth } from "@/components/auth/auth-provider";
import { PRIME_VIEW_COLUMNS, primeShipmentRowSchema, primeShipmentsKey, primeViewFromRow } from "@/hooks/use-prime-shipments";
import { fetchAllPages } from "@/lib/repositories/fetch-all-pages";
import { supabase } from "@/lib/supabase";
import type { PrimeShipmentView } from "@/lib/prime/chip-state";
import { primeReturnStillOpen } from "@/lib/prime/track";

/** These orders are closed (taken in), so the status sync reads their parcels for this long only (lib/prime/sync.ts). */
const LOOKBACK_DAYS = 60;

export interface PrimeOpenReturn {
    orderId: string;
    orderNumber: string;
    customerName: string;
    view: PrimeShipmentView;
}

const rowSchema = primeShipmentRowSchema.extend({
    orders: z.object({
        order_id: z.string(),
        customer_name: z.string().nullable().transform((v) => v ?? ""),
    }),
});

async function fetchOpenReturns(tenantId: string): Promise<PrimeOpenReturn[]> {
    const since = new Date(Date.now() - LOOKBACK_DAYS * 86_400_000).toISOString();
    const rows = await fetchAllPages<unknown>((from, to) =>
        supabase.from("prime_shipments")
            .select(`${PRIME_VIEW_COLUMNS}, orders!inner(order_id, customer_name)`)
            .eq("tenant_id", tenantId)
            .eq("orders.status", "rejected")
            .is("orders.deleted_at", null)
            .is("cancelled_at", null)
            .gte("sent_at", since)
            .order("id")
            .range(from, to),
    );
    const open: PrimeOpenReturn[] = [];
    for (const row of z.array(rowSchema).parse(rows)) {
        const view = primeViewFromRow(row);
        if (!primeReturnStillOpen(view)) continue;
        open.push({ orderId: row.order_id, orderNumber: row.orders.order_id, customerName: row.orders.customer_name, view });
    }
    // Longest waiting at Prime first.
    return open.sort((a, b) => Date.parse(a.view.statusChangedAt ?? a.view.sentAt) - Date.parse(b.view.statusChangedAt ?? b.view.sentAt));
}

/**
 * Returns the store already took in that Prime still lists as on their way
 * back: they stay open in Prime's app («استلم رواجعك») until someone scans
 * them there. Read only while the desk's Prime tab is open; keyed under the
 * Prime shipments key, so a take-in or a status sync refreshes it.
 */
export function usePrimeOpenReturns(enabled: boolean) {
    const { session, clientReady, tenantId } = useAuth();
    return useQuery({
        queryKey: [...primeShipmentsKey(tenantId), "open-after-take-in"],
        enabled: enabled && !!session && clientReady && !!tenantId,
        staleTime: 30_000,
        queryFn: () => {
            if (!tenantId) throw new Error("No active tenant");
            return fetchOpenReturns(tenantId);
        },
    });
}
