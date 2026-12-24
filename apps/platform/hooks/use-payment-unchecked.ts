"use client";

import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/components/auth/auth-provider";
import { orderKeys } from "@/hooks/use-orders-query";
import { useOrdersListSettledOnce } from "@/hooks/orders-list-coverage";
import { sideRead } from "@/lib/side-read";

const EMPTY: readonly string[] = [];

/**
 * Delivered or completed orders of the last 30 days whose payment nobody has
 * checked yet, across all dates (the list loads only today by default). Keyed
 * under `orderKeys.lists()` so ticking an order drops it from the queue.
 */
export function usePaymentUnchecked(): readonly string[] {
    const { session, clientReady, tenantId } = useAuth();
    // Not needed for the first card: waits for the list (see useOrdersListSettledOnce).
    const listSettled = useOrdersListSettledOnce();
    const { data } = useQuery({
        queryKey: [...orderKeys.lists(), "payment-unchecked", tenantId],
        queryFn: () => {
            if (!tenantId) throw new Error("No active tenant");
            return sideRead("paymentUnchecked", tenantId);
        },
        enabled: !!session && clientReady && !!tenantId && listSettled,
        staleTime: 60_000,
    });
    return data ?? EMPTY;
}
