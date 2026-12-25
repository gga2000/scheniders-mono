"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useAuth } from "@/hooks/use-auth";
import { exitLinesSchema, exitMonths } from "@/lib/products/stock-exits";
import { supabase } from "@/lib/supabase";

/** How many months «وين راحت القطع» looks back. */
const MONTHS = 6;

/** Pieces that left the shelf by month and reason. The database takes products.edit for it. */
export function useStockExitMonths(enabled: boolean) {
    const { tenantId } = useAuth();
    return useQuery({
        queryKey: ["stock-exits", tenantId] as const,
        enabled: enabled && !!tenantId,
        staleTime: 60_000,
        queryFn: async () => {
            const { data, error } = await supabase.rpc("stock_exit_months", { p_tenant_id: tenantId ?? "", p_months: MONTHS });
            if (error) throw error;
            return exitMonths(data);
        },
    });
}

/** One month's pieces that were not sold: which, why, and who wrote it. */
export function useStockExitLines(month: string) {
    const { tenantId } = useAuth();
    return useQuery({
        queryKey: ["stock-exits", tenantId, month] as const,
        enabled: !!tenantId,
        staleTime: 60_000,
        placeholderData: keepPreviousData,
        queryFn: async () => {
            const { data, error } = await supabase.rpc("stock_exit_lines", { p_tenant_id: tenantId ?? "", p_month: month });
            if (error) throw error;
            return exitLinesSchema.parse(data);
        },
    });
}
