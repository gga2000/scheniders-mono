"use client";

import { useMemo } from "react";
import { queryOptions, useQuery } from "@tanstack/react-query";
import { orderKeys } from "@/hooks/use-orders-query";
import { orderRepository } from "@/lib/repositories/order-repository";
import type { Order } from "@/types/order";

/** One order with every column; the rows of a list leave some out (LIST_COLUMNS). */
export function wholeOrderQuery(id: string) {
    return queryOptions({
        queryKey: orderKeys.detail(id),
        queryFn: () => orderRepository.findById(id),
        staleTime: 15_000,
    });
}

/**
 * The open order: its list row at once, and the rest of its columns when they
 * arrive. The row is the copy this device's own changes land on first, so it
 * wins over the whole order unless that one is a newer version.
 */
export function useOpenOrder(row: Order | null): Order | null {
    const id = row?.id ?? null;
    const { data: whole } = useQuery({ ...wholeOrderQuery(id ?? ""), enabled: id !== null });
    return useMemo(() => {
        if (!row || !whole || whole.id !== row.id) return row;
        return (whole.version ?? 0) > (row.version ?? 0) ? { ...row, ...whole } : { ...whole, ...row };
    }, [row, whole]);
}
