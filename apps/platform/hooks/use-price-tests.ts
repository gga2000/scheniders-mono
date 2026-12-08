"use client";

// =====================================================================
// Price tests: one product sold at two or more prices at once on the
// storefront, and each price's profit per visitor (Offers → price test).
// =====================================================================
// Members read the tests; the report needs system.financials.view (the
// database function checks it). The numbers are worked out here from the
// report's rows (@scheniders/shared analyzePriceTest), so the page and the
// rule that calls a winner are one and the same.
// =====================================================================

import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import { priceTestArmsSchema, priceTestReportSchema, type PriceTestReport } from "@scheniders/shared";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/hooks/use-auth";

const priceTestRowSchema = z.object({
    id: z.string(),
    product_id: z.string(),
    name: z.string(),
    status: z.enum(["running", "stopped"]),
    arms: priceTestArmsSchema,
    started_at: z.string(),
    stopped_at: z.string().nullable(),
});
export type PriceTestRow = z.infer<typeof priceTestRowSchema>;

/** The store's price tests, running first, newest first. */
export function usePriceTests({ enabled = true }: { enabled?: boolean } = {}) {
    const { tenantId } = useAuth();
    return useQuery({
        queryKey: ["price-tests", tenantId],
        enabled: enabled && !!tenantId,
        queryFn: async (): Promise<PriceTestRow[]> => {
            const { data, error } = await supabase
                .from("price_tests")
                .select("id, product_id, name, status, arms, started_at, stopped_at")
                .eq("tenant_id", tenantId ?? "")
                .order("started_at", { ascending: false });
            if (error) throw error;
            const rows = z.array(priceTestRowSchema).parse(data ?? []);
            return [...rows.filter((r) => r.status === "running"), ...rows.filter((r) => r.status === "stopped")];
        },
    });
}

/** One test's report: visitors per price and every counted order. Refreshed
 *  every few minutes while the page is open. */
export function usePriceTestReport(testId: string | null) {
    return useQuery({
        queryKey: ["price-tests", "report", testId],
        enabled: !!testId,
        refetchInterval: 5 * 60_000,
        queryFn: async (): Promise<PriceTestReport> => {
            const { data, error } = await supabase.rpc("price_test_report", { p_test_id: testId ?? "" });
            if (error) throw error;
            return priceTestReportSchema.parse(data);
        },
    });
}
