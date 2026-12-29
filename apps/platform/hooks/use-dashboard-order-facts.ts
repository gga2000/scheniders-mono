"use client";

import { useQuery } from "@tanstack/react-query";
import type { z } from "zod";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/components/auth/auth-provider";
import { useFinancialVisibility } from "@/components/providers/financial-visibility-provider";
import { CACHE_PRESETS } from "@/lib/query-config";
import type { DateRangeKey, TrendDays } from "@/lib/analytics/dashboard-calculations";
import { DASHBOARD_KEY } from "@/lib/analytics/dashboard-metrics-read";
import {
    factColumns,
    factFilter,
    fetchAllPages,
    geoFactSchema,
    trendFactSchema,
    type GeoFact,
    type OrderFactsWindow,
    type TrendFact,
} from "@/lib/analytics/dashboard-order-facts";

/** The orders Home counts: this shop's own, on the books, sold and real. */
export const countedOrders = (tenantId: string, columns: string) =>
    supabase
        .from("orders")
        .select(columns)
        .eq("tenant_id", tenantId)
        .eq("is_archived", false)
        .is("deleted_at", null)
        // Stock taken in person is not a sale: Orders and get_dashboard_metrics leave it out too.
        .is("take_kind", null)
        // A test order is never a sale: Finances and the exports leave it out too.
        .not("is_test", "is", true)
        .neq("status", "pending_checkout");

/**
 * Complete per-order facts for the dashboard's trend chart and map, read from the
 * server for exactly their window (see lib/analytics/dashboard-order-facts.ts).
 *
 * Keyed under DASHBOARD_KEY, so whatever refreshes the metrics refreshes these too.
 */
function useOrderFacts<T>(window: OrderFactsWindow, schema: z.ZodType<T>, wanted = true) {
    const { session, clientReady, tenantId } = useAuth();
    const { canReveal } = useFinancialVisibility();
    const param = window.kind === "trend" ? window.days : window.range;

    return useQuery<T[]>({
        queryKey: [...DASHBOARD_KEY, "order-facts", tenantId, window.kind, param, canReveal],
        queryFn: async () => {
            if (!tenantId) throw new Error("dashboard order facts requested without a tenant");
            const filter = factFilter(window);
            const columns = factColumns(window.kind, canReveal);
            const rows = await fetchAllPages(async (from, to) => {
                let query = countedOrders(tenantId, columns);
                if (filter.type === "or") query = query.or(filter.expression);
                // A stable order is what makes offset paging complete.
                const { data, error } = await query.order("id", { ascending: true }).range(from, to);
                if (error) throw error;
                return data ?? [];
            });
            return schema.array().parse(rows);
        },
        enabled: wanted && !!session && clientReady && !!tenantId,
        staleTime: CACHE_PRESETS.FREQUENT.staleTime,
        gcTime: CACHE_PRESETS.FREQUENT.gcTime,
        refetchOnWindowFocus: true,
        retry: 2,
    });
}

/** Orders created, scheduled or realized in the last `days` Baghdad days. */
export function useTrendFacts(days: TrendDays, wanted = true) {
    return useOrderFacts<TrendFact>({ kind: "trend", days }, trendFactSchema, wanted);
}

/** The dashboard range's orders (arrived or scheduled in it), by governorate. */
export function useGeoFacts(range: DateRangeKey) {
    return useOrderFacts<GeoFact>({ kind: "geo", range }, geoFactSchema);
}
