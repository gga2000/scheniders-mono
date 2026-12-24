"use client";

import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/components/auth/auth-provider";
import { sideRead } from "@/lib/side-read";

/**
 * Whether this shop normally charges delivery on top of the items, read from
 * its latest delivery orders (lib/orders/delivery-note). The order cards use it
 * to decide whether an order without a fee is worth a «توصيل مجاني» line.
 * False while loading or when the read fails: the line is a hint, never a gate.
 */
export function useShopChargesDelivery(): boolean {
    const { tenantId } = useAuth();
    const { data } = useQuery({
        queryKey: ["shop-delivery-habit", tenantId],
        enabled: !!tenantId,
        staleTime: 10 * 60_000,
        queryFn: async (): Promise<boolean> => (tenantId ? sideRead("chargesDelivery", tenantId) : false),
    });
    return data ?? false;
}
