"use client";

// =====================================================================
// What each offer and code brought (/offers/results)
// =====================================================================
// offer_results and offer_result_detail check the membership themselves and
// hide what the shop kept from members who may not see cost. The orders of
// an opened offer are read as rows, under the member's own row rules.
// =====================================================================

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { z } from "zod";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/hooks/use-auth";
import {
    offerResultDetailSchema,
    offerResultsSchema,
    type OfferResultDetail,
    type OfferResults,
    type ResultPeriod,
    type ResultRow,
} from "@/lib/offers/offer-results";

const DAY_MS = 86_400_000;

function range(period: ResultPeriod): { _from: string; _to: string } {
    const now = Date.now();
    return { _from: new Date(now - period * DAY_MS).toISOString(), _to: new Date(now).toISOString() };
}

export function useOfferResults(period: ResultPeriod) {
    const { tenantId } = useAuth();
    return useQuery({
        queryKey: ["offer-results", tenantId, period] as const,
        enabled: !!tenantId,
        // Changing the period keeps the old numbers (dimmed) until the new ones land.
        placeholderData: keepPreviousData,
        queryFn: async (): Promise<OfferResults> => {
            const { data, error } = await supabase.rpc("offer_results", { _tenant_id: tenantId ?? "", ...range(period) });
            if (error) throw error;
            return offerResultsSchema.parse(data);
        },
    });
}

const orderRowSchema = z.object({
    id: z.string(),
    order_id: z.string().nullable(),
    customer_name: z.string().nullable(),
    status: z.string(),
    created_at: z.string(),
});

export type ResultOrder = OfferResultDetail["orders"][number] & Omit<z.infer<typeof orderRowSchema>, "id">;

export interface OfferResultDetailView {
    daily: OfferResultDetail["daily"];
    /** Newest first, at most 100. */
    orders: ResultOrder[];
}

/** One offer's days and orders, while its window is open. */
export function useOfferResultDetail(row: Pick<ResultRow, "key" | "kind" | "ids"> | null, period: ResultPeriod) {
    const { tenantId } = useAuth();
    return useQuery({
        queryKey: ["offer-results", tenantId, period, row?.key ?? null] as const,
        enabled: !!tenantId && !!row,
        queryFn: async (): Promise<OfferResultDetailView> => {
            if (!row || !tenantId) return { daily: [], orders: [] };
            const { data, error } = await supabase.rpc("offer_result_detail", { _tenant_id: tenantId, _kind: row.kind, _ids: row.ids, ...range(period) });
            if (error) throw error;
            const detail = offerResultDetailSchema.parse(data);
            if (detail.orders.length === 0) return { daily: detail.daily, orders: [] };
            const { data: found, error: rowsError } = await supabase
                .from("orders")
                .select("id, order_id, customer_name, status, created_at")
                .eq("tenant_id", tenantId)
                .in(
                    "id",
                    detail.orders.map((o) => o.id),
                );
            if (rowsError) throw rowsError;
            const byId = new Map(z.array(orderRowSchema).parse(found ?? []).map((o) => [o.id, o]));
            return {
                daily: detail.daily,
                orders: detail.orders.flatMap((o) => {
                    const facts = byId.get(o.id);
                    return facts ? [{ ...facts, ...o }] : [];
                }),
            };
        },
    });
}
