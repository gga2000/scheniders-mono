"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/hooks/use-auth";
import { priceStoryKeys } from "@/hooks/use-products-query";
import { productReportSchema, type ProductReport, type ReportPeriod } from "@/lib/products/product-report";

/** A report with the moment it was read, in milliseconds. */
export type LoadedReport = ProductReport & { readAt: number };

/** One product's report. product_report checks the membership itself and hides cost from members who may not see it. */
export function useProductReport(productId: string, period: ReportPeriod) {
    const { tenantId } = useAuth();
    return useQuery({
        queryKey: [...priceStoryKeys.reports(tenantId), productId, period] as const,
        enabled: !!tenantId,
        // Changing the period keeps the old numbers (dimmed) until the new ones land.
        placeholderData: keepPreviousData,
        queryFn: async (): Promise<LoadedReport> => {
            const { data, error } = await supabase.rpc("product_report", { p_tenant_id: tenantId ?? "", p_product_id: productId, p_days: period });
            if (error) throw error;
            return { ...productReportSchema.parse(data), readAt: Date.now() };
        },
    });
}
