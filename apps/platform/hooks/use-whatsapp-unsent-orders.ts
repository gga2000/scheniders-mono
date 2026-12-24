"use client";

import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/components/auth/auth-provider";
import { orderKeys } from "@/hooks/use-orders-query";
import { useOrdersListSettledOnce } from "@/hooks/orders-list-coverage";
import { sideRead } from "@/lib/side-read";

const EMPTY: readonly string[] = [];

/**
 * Orders of the last 30 days still waiting for the customer whose automatic
 * WhatsApp did not go out (Fermi B2), across all dates (the list loads only
 * today by default). Keyed under `orderKeys.lists()` so a status change
 * refreshes it.
 */
export function useWhatsAppUnsentOrders(): readonly string[] {
    const { session, clientReady, tenantId } = useAuth();
    // Not needed for the first card: waits for the list (see useOrdersListSettledOnce).
    const listSettled = useOrdersListSettledOnce();
    const { data } = useQuery({
        queryKey: [...orderKeys.lists(), "whatsapp-unsent", tenantId],
        queryFn: () => {
            if (!tenantId) throw new Error("No active tenant");
            return sideRead("whatsappUnsent", tenantId);
        },
        enabled: !!session && clientReady && !!tenantId && listSettled,
        staleTime: 60_000,
    });
    return data ?? EMPTY;
}
