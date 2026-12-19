"use client";

import { useCallback, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/components/auth/auth-provider";
import { orderKeys } from "@/hooks/use-orders-query";
import { productKeys } from "@/hooks/use-products-query";
import { processReturn, type ReturnDestination, type ReturnItemDestination } from "@/lib/returns/process-return";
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
}

/**
 * Takes many returned parcels in at once, every piece to the same place
 * (back on the shelf unless the target says open box or damaged).
 * One after another, not all at once, so the caller learns which ones went
 * through before it says so; a parcel that fails stays for the desk to file
 * by hand. The order lists, the Prime parcels and the stock are read again
 * once at the end.
 */
export function useBulkTakeIn() {
    const queryClient = useQueryClient();
    const { tenantId } = useAuth();
    const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);

    const run = useCallback(async (targets: readonly TakeInTarget[], by: { name: string; avatar: string | null }): Promise<TakeInResult> => {
        const result: TakeInResult = { done: [], failed: [] };
        setProgress({ done: 0, total: targets.length });
        try {
            for (const target of targets) {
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
                } catch {
                    // Reported to the desk by name; the parcel stays to be filed by hand.
                    result.failed.push(target.order);
                }
                setProgress({ done: result.done.length + result.failed.length, total: targets.length });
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
