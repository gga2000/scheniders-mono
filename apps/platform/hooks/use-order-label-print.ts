"use client";

import { useCallback } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/hooks/use-auth";
import { DISPATCH_QUEUE_KEY } from "@/hooks/use-dispatch-queue";
import { useLanguage } from "@/hooks/use-language";
import { orderKeys, patchRow } from "@/hooks/use-orders-query";
import { toast } from "@/hooks/use-toast";
import { useWarmWhenQuiet } from "@/hooks/use-warm-when-quiet";
import { getQueueFlags, hasBlockingFlag } from "@/lib/dispatch-queue";
import { PRINT_BATCHES_KEY } from "@/lib/print-batches-key";
import { openPrintWindow } from "@/lib/print-window";
import { reportError } from "@/lib/report-error";
import { canAccessRoute } from "@/lib/route-permissions";
import type { Order } from "@/lib/supabase";

// The label is the shipping desk's own drawing (QR, shop marks): it downloads once the page is quiet, not with the list.
const loadPrinter = () => import("@/lib/orders/print-order-label").then((m) => m.printOrderLabel);

/**
 * «اطبع الوصل» on a confirmed order's card: the label prints from the order
 * itself, without going to the shipping desk. Undefined for someone who may
 * not print (the desk's own rule).
 *
 * `catchUpOrder` (use-order-crud.ts) reads the order back after the print is
 * saved: saving moves its version, and the next change must be based on it.
 */
export function useOrderLabelPrint(catchUpOrder: (orderId: string, source: string) => Promise<void>): ((order: Order) => Promise<void>) | undefined {
    const { t } = useLanguage();
    const queryClient = useQueryClient();
    const { permissions, role, tenantId } = useAuth();
    useWarmWhenQuiet(loadPrinter);

    const print = useCallback(async (order: Order) => {
        if (!tenantId) return;
        const incomplete = () => toast.warning(t("orders.label.incompleteTitle"), t("orders.label.incompleteBody"));
        if (hasBlockingFlag(getQueueFlags(order))) {
            incomplete();
            return;
        }
        // Opened before any await so pop-up blockers allow it.
        const printWindow = openPrintWindow(t("orders.label.preparing"));
        if (!printWindow) {
            toast.error(t("printing.popupBlockedTitle"), t("printing.popupBlockedBody"));
            return;
        }
        const showPrinted = (printCount: number) =>
            queryClient.setQueriesData<Order[]>({ queryKey: orderKeys.lists() }, (rows) => patchRow(rows, { id: order.id, print_count: printCount }));
        try {
            const printOrderLabel = await loadPrinter();
            const result = await printOrderLabel({
                order,
                printWindow,
                queryClient,
                tenantId,
                onRecorded: (printCount) => {
                    showPrinted(printCount);
                    void catchUpOrder(order.id, "labelPrinted");
                    // The desk reads both again when it is next opened.
                    void queryClient.invalidateQueries({ queryKey: DISPATCH_QUEUE_KEY });
                    void queryClient.invalidateQueries({ queryKey: PRINT_BATCHES_KEY });
                },
            });
            if (result.kind === "printed") {
                if (result.recordError) toast.error(t("printing.notRecordedTitle"), result.recordError);
                return;
            }
            printWindow.close();
            if (result.kind === "printed_before") {
                showPrinted(result.printCount);
                toast.warning(t("orders.label.printedBeforeTitle"), t("orders.label.printedBeforeBody"));
            } else if (result.kind === "incomplete") {
                incomplete();
            } else {
                void catchUpOrder(order.id, "labelRefused");
                toast.warning(t(`printing.primeReason.${result.kind}`), t("orders.label.changedBody"));
            }
        } catch (error) {
            printWindow.close();
            reportError(error);
            toast.error(t("orders.label.failedTitle"), t("orders.label.failedBody"));
        }
    }, [t, queryClient, tenantId, catchUpOrder]);

    return canAccessRoute("/printing", role, permissions) ? print : undefined;
}
