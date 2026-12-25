"use client";

import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/hooks/use-auth";
import { pulseMap, stockPulseSchema, type PulseMap } from "@/lib/products/stock-pulse";
import { fetchAllPages } from "@/lib/repositories/fetch-all-pages";
import { supabase } from "@/lib/supabase";

/** How each product and size sells, and how long it was on the shelf, by its own id. */
export function useStockPulse() {
    const { tenantId } = useAuth();
    return useQuery({
        queryKey: ["stock-pulse", tenantId] as const,
        enabled: !!tenantId,
        staleTime: 60_000,
        queryFn: async (): Promise<PulseMap> => {
            // The API stops at 1000 rows without an error, and a size is a row.
            const rows = await fetchAllPages<unknown>((from, to) => supabase.rpc("stock_pulse", { p_tenant_id: tenantId ?? "" }).range(from, to));
            return pulseMap(stockPulseSchema.parse(rows));
        },
    });
}
