"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/components/auth/auth-provider";
import { CACHE_PRESETS } from "@/lib/query-config";
import { readReportOrders, reportOrdersSpan } from "@/lib/analytics/report-orders-read";
import type { ReportOrder, ReportRange } from "@/lib/analytics/report-order-facts";
import { takeBootReport } from "@/lib/boot/report-take";

/**
 * Every order the report needs (readReportOrders). The first read of a page
 * load takes the rows the server read while the page's code was downloading
 * (lib/boot/report.ts), when they are for this user, shop and period.
 */
export function useReportOrders(range: ReportRange) {
    const { session, clientReady, tenantId } = useAuth();
    const userId = session?.user.id;
    const { from, to } = reportOrdersSpan(range);

    return useQuery<ReportOrder[]>({
        queryKey: ["reports", "orders", tenantId, from, to],
        queryFn: async () => {
            if (!tenantId || !userId) throw new Error("report orders requested without a tenant");
            return await takeBootReport({ userId, tenantId, from, to }) ?? readReportOrders(supabase, tenantId, range);
        },
        // Changing the range keeps the last report on screen (dimmed by the page) instead of
        // tearing the whole page down to a skeleton and closing the date picker.
        placeholderData: keepPreviousData,
        enabled: !!session && clientReady && !!tenantId,
        staleTime: CACHE_PRESETS.FREQUENT.staleTime,
        gcTime: CACHE_PRESETS.FREQUENT.gcTime,
        refetchOnWindowFocus: true,
        retry: 2,
    });
}
