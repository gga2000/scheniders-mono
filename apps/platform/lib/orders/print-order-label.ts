import type { QueryClient } from "@tanstack/react-query";
import { readLabelBrand } from "@/hooks/use-label-brand";
import { getQueueFlags, hasBlockingFlag } from "@/lib/dispatch-queue";
import { labelsForPrint } from "@/lib/labels-for-print";
import { labelRunName, ordersOfRun, recordPrintRun } from "@/lib/print-runs";
import { writePrintWindow } from "@/lib/print-window";
import type { Order } from "@/lib/supabase";

/** What became of a label asked for from an order's card. */
export type LabelPrintResult =
    /** In the print window. `recordError` when the print could not be saved: the order still reads as not printed. */
    | { kind: "printed"; printCount: number; recordError?: string }
    /** Printed by someone since this card was read. Nothing was printed now. */
    | { kind: "printed_before"; printCount: number }
    | { kind: "not_found" | "not_confirmed" | "incomplete" };

interface LabelPrintJob {
    /** The card's row. A list row lacks what a label needs, so the order is read again. */
    order: Pick<Order, "id" | "print_count">;
    /** Opened by the press itself (openPrintWindow); the label is written into it. */
    printWindow: Window;
    queryClient: QueryClient;
    tenantId: string;
    /** Called once the print is saved, before the print dialog opens: the dialog pauses this tab until it is closed. */
    onRecorded: (printCount: number) => void;
}

/**
 * Prints one confirmed order's label from its card, the same label the shipping
 * desk prints. The order is read fresh: one cancelled or already printed by a
 * colleague since the list was loaded does not come out of the printer.
 */
export async function printOrderLabel({ order, printWindow, queryClient, tenantId, onRecorded }: LabelPrintJob): Promise<LabelPrintResult> {
    const [[fresh], brand] = await Promise.all([ordersOfRun({ order_ids: [order.id] }, []), readLabelBrand(queryClient, tenantId)]);
    if (!fresh) return { kind: "not_found" };
    if (fresh.status !== "confirmed") return { kind: "not_confirmed" };
    if (hasBlockingFlag(getQueueFlags(fresh))) return { kind: "incomplete" };
    const before = fresh.print_count ?? 0;
    if (before > (order.print_count ?? 0)) return { kind: "printed_before", printCount: before };

    const html = await labelsForPrint([fresh], brand, true);
    const recorded = await recordPrintRun([fresh.id], labelRunName());
    if (recorded.success) onRecorded(before + 1);
    writePrintWindow(printWindow, html);
    return recorded.success ? { kind: "printed", printCount: before + 1 } : { kind: "printed", printCount: before, recordError: recorded.error };
}
