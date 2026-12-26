"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase, Order, PrintBatch } from "@/lib/supabase";
import { useAuth } from "@/components/auth/auth-provider";
import { exportOrdersToPrimeCSV } from "@/lib/export-utils";
import { PRINT_BATCHES_KEY } from "@/lib/print-batches-key";
import { recordPrintRun, type RecordedRun } from "@/lib/print-runs";

/** Runs shown on the history tab. */
const HISTORY_LIMIT = 50;

/**
 * Recorded runs of the dispatch desk: label prints and Prime hand-offs, both
 * stored as `print_batches` rows so either can be printed or exported again.
 */
export function usePrinting() {
    const { tenantId } = useAuth();
    const queryClient = useQueryClient();
    const batches = useQuery({
        queryKey: [...PRINT_BATCHES_KEY, tenantId],
        enabled: Boolean(tenantId),
        queryFn: async (): Promise<PrintBatch[]> => {
            const { data, error } = await supabase
                .from("print_batches")
                .select("*")
                .eq("tenant_id", tenantId)
                .order("created_at", { ascending: false })
                .limit(HISTORY_LIMIT);
            if (error) throw error;
            return data ?? [];
        },
    });
    const refreshBatches = () => queryClient.invalidateQueries({ queryKey: PRINT_BATCHES_KEY });

    /** Record a run (lib/print-runs.ts); the history tab shows it at once. */
    async function recordPrint(orderIds: string[], batchName: string, template: "dispatch" | "prime" = "dispatch"): Promise<RecordedRun> {
        const run = await recordPrintRun(orderIds, batchName, template);
        if (run.success) await refreshBatches();
        return run;
    }

    const logExport = async (orderCount: number, succeeded: boolean, failureStage?: "file" | "batch_record", message?: string) => {
        const { error } = await supabase.rpc("log_shipping_export", {
            p_tenant_id: tenantId,
            p_company: "prime",
            p_order_count: orderCount,
            p_succeeded: succeeded,
            p_failure_stage: failureStage ?? null,
            p_error_message: message ?? null,
        });
        if (error) console.error("Could not log shipping export:", error.message);
    };

    /** Download the Prime file for these orders. A failure is logged; nothing is recorded. */
    async function downloadPrimeFile(
        orders: Order[],
        filename: string
    ): Promise<{ success: true } | { success: false; error: string }> {
        try {
            await exportOrdersToPrimeCSV(orders.map((o) => o.id), orders, filename);
            return { success: true };
        } catch (err) {
            const message = err instanceof Error ? err.message : "Could not complete the export";
            await logExport(orders.length, false, "file", message);
            return { success: false, error: message };
        }
    }

    /**
     * Save a Prime hand-off as a run and log it. Call it after any status move:
     * recording bumps each order's version, which would make a later status
     * move of the same orders a false "changed by someone else" conflict.
     */
    async function recordPrimeRun(orders: Order[]): Promise<boolean> {
        const run = await recordPrint(
            orders.map((o) => o.id),
            `Prime Export ${new Date().toLocaleDateString("en-GB")}`,
            "prime"
        );
        await logExport(orders.length, run.success, run.success ? undefined : "batch_record", run.success ? undefined : run.error);
        return run.success;
    }

    return { batches, recordPrint, downloadPrimeFile, recordPrimeRun };
}
