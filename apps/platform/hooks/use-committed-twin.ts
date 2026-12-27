"use client";

import { useMemo } from "react";
import { useCustomerOrderHistory } from "@/hooks/use-customer-order-history";
import { buildDuplicateWindowIndex, committedTwinBlockingConfirm } from "@/lib/duplicate-window";
import type { Order } from "@/types/order";

type TwinOf = (orderId: string) => Order | undefined;

/**
 * The customer's other order that is already on its way out, also for an open
 * order from a day the list does not hold. The list's own check (`listed`,
 * hooks/use-duplicate-window-alerts.ts) knows only the loaded days, and its
 * silence about any other order would read as "no duplicate": that order's
 * customer is looked up on its own.
 */
export function useCommittedTwin(orders: readonly Order[], listed: TwinOf, openOrder: Order | null): TwinOf {
    const outside = openOrder && !orders.some((order) => order.id === openOrder.id) ? openOrder : null;
    const others = useCustomerOrderHistory(outside?.phone);
    const index = useMemo(
        () => (outside ? buildDuplicateWindowIndex([outside, ...others.filter((order) => order.id !== outside.id)]) : null),
        [outside, others],
    );
    return (orderId) => (index && orderId === outside?.id ? committedTwinBlockingConfirm(orderId, index) : listed(orderId));
}
