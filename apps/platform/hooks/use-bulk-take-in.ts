"use client";

import { useCallback, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/components/auth/auth-provider";
import { orderKeys } from "@/hooks/use-orders-query";
import { productKeys } from "@/hooks/use-products-query";
import { isAfterSaleRefusal, ordersWithAfterSaleLines, processReturn, type ReturnDestination, type ReturnItemDestination } from "@/lib/returns/process-return";
import { isAfterSaleOrder } from "@/lib/returns/classify-scan";
import { returnDestinations } from "@/lib/returns/piece-count";
import type { Order } from "@/types/order";

export interface TakeInTarget {
    order: Order;
    /** The reason filed on the return: the courier's, else the desk's default. */
    reasonLabel: string;
    /** Where every piece goes; back on the shelf when not given. */
    dest?: ReturnDestination;
}

export interface TakeInDone {
    order: Order;
    destinations: ReturnItemDestination[];
}

export interface TakeInResult {
    done: TakeInDone[];
    failed: Order[];
    /** Refund and replacement orders, left alone: their pieces come in on their after-sale lines. */
    afterSale: Order[];
}

/**
 * Takes many returned parcels in at once, every piece to the same place
 * (back on the shelf unless the target says open box or damaged).
 * One after another, not all at once, so the caller learns which ones went
 * through before it says so; a parcel that fails stays for the desk to file
 * by hand. Refund and replacement orders are never rejected here: they are
 * handed back in `afterSale`. The order lists, the Prime parcels and the stock are read again
 * once at the end.
 */
export function useBulkTakeIn() {
    const queryClient = useQueryClient();
    const { tenantId } = useAuth();
    const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);

    const run = useCallback(async (targets: readonly TakeInTarget[], by: { name: string; avatar: string | null }): Promise<TakeInResult> => {
        const result: TakeInResult = { done: [], failed: [], afterSale: [] };
        setProgress({ done: 0, total: targets.length });
        try {
            let withLines: Set<string>;
            try {
                withLines = tenantId ? await ordersWithAfterSaleLines(tenantId, targets.map((x) => x.order)) : new Set();
            } catch {
                // Cannot tell a refund from a parcel: nothing is touched, all are reported.
                result.failed.push(...targets.map((x) => x.order));
                return result;
            }
            for (const target of targets) {
                if (isAfterSaleOrder(target.order, withLines.has(target.order.id))) {
                    result.afterSale.push(target.order);
                    continue;
                }
                const destinations = returnDestinations(target.order.items || [], {}, () => target.dest ?? "restock");
                try {
                    await processReturn({
                        orderId: target.order.id,
                        tenantId,
                        reasonLabel: target.reasonLabel,
                        changedByName: by.name,
                        changedByAvatar: by.avatar,
                        destinations,
                    });
                    result.done.push({ order: target.order, destinations });
                } catch (error) {
                    // Reported to the desk by name; the parcel stays to be filed by hand.
                    (isAfterSaleRefusal(error) ? result.afterSale : result.failed).push(target.order);
                }
                setProgress({ done: result.done.length + result.failed.length + result.afterSale.length, total: targets.length });
            }
        } finally {
            setProgress(null);
            void queryClient.invalidateQueries({ queryKey: orderKeys.lists() });
            void queryClient.invalidateQueries({ queryKey: productKeys.lists() });
        }
        return result;
    }, [queryClient, tenantId]);

    return { run, progress, running: progress !== null };
}
