"use client";

import { useMemo } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useAuth } from "@/components/auth/auth-provider";
import { orderKeys } from "@/hooks/use-orders-query";
import { orderRepository } from "@/lib/repositories/order-repository";
import type { Order } from "@/types/order";
import { usePrimeBoard, type PrimeBoardData, type PrimeBoardOrder } from "@/hooks/use-prime-board";
import { usePrimeConnection } from "@/hooks/use-prime-link";
import { primeProblemsFrom, type PrimeProblem } from "@/lib/prime/problems";
import { primeQueueOf, primeQueues, type PrimeQueue, type PrimeQueueId } from "@/lib/prime/queues";
import type { PrimeShipmentView } from "@/lib/prime/chip-state";
import { useOrderStore } from "@/store/use-order-store";

export interface PrimeQueues {
    connected: boolean;
    /** The Prime link status has answered (connected is known). */
    checked: boolean;
    queues: Record<PrimeQueueId, PrimeQueue> | null;
    /** The parcels and their orders the queues were read from, for the card strips. */
    data: PrimeBoardData | null;
    /** The board could not be read and there is no earlier read to show. */
    failed: boolean;
    retry: () => void;
}

/**
 * The «معالجة» and «راجع» queues (lib/prime/queues.ts), read from the Prime
 * board's shipments rather than the list: the list holds one date window,
 * and a parcel waiting on someone can be from any day.
 */
export function usePrimeQueues(): PrimeQueues {
    const { connected, checked } = usePrimeConnection();
    const { data, isError, refetch } = usePrimeBoard(connected);
    return { connected, checked, queues: data ? queuesOf(data) : null, data, failed: isError && !data, retry: () => void refetch() };
}

/** Built once per board read and shared by every chip and card. */
const queueCache = new WeakMap<PrimeBoardData, Record<PrimeQueueId, PrimeQueue>>();

function queuesOf(data: PrimeBoardData): Record<PrimeQueueId, PrimeQueue> {
    let queues = queueCache.get(data);
    if (!queues) {
        queues = primeQueues(primeProblemsFrom(data.views, data.orders, data.readAt));
        queueCache.set(data, queues);
    }
    return queues;
}

export interface PrimeQueueEntry {
    queue: PrimeQueueId;
    problem: PrimeProblem;
    view: PrimeShipmentView;
    order: PrimeBoardOrder;
}

/**
 * The order's place in the Prime queue that is on (its problem, parcel and
 * board order), or null when no queue is on or the order is not in it.
 */
export function usePrimeQueueEntry(orderId: string): PrimeQueueEntry | null {
    const queue = useOrderStore((s) => s.primeQueue);
    const { queues, data } = usePrimeQueues();
    if (!queue || !queues || !data) return null;
    const problem = queues[queue].byOrder.get(orderId);
    const view = data.views.get(orderId);
    const order = data.orders.get(orderId);
    if (!problem || !view || !order || primeQueueOf(problem) !== queue) return null;
    return { queue, problem, view, order };
}

/**
 * The orders of the chosen Prime queue, in the queue's order, or null while
 * no queue is chosen. Rows the list already holds are shown as the live copy
 * (realtime and optimistic updates patch it), like search results.
 */
export function usePrimeQueueOrders(queue: PrimeQueueId | null, liveOrders: readonly Order[]): Order[] | null {
    const { ids, query } = useQueueRows(queue);
    return useMemo(() => {
        if (queue === null) return null;
        const live = new Map<string, Order>();
        for (const o of liveOrders) live.set(o.id, o);
        const fetched = new Map<string, Order>();
        for (const o of query.data ?? []) fetched.set(o.id, o);
        const rows: Order[] = [];
        for (const id of ids) {
            const row = live.get(id) ?? fetched.get(id);
            if (row) rows.push(row);
        }
        return rows;
    }, [queue, ids, liveOrders, query.data]);
}

/**
 * The chosen queue's orders someone already marked handled. The list shows
 * them folded under one green bar at the bottom (prime-handled-fold), so the
 * cards on top are only what still needs someone.
 */
export function usePrimeQueueHandledIds(queue: PrimeQueueId | null): ReadonlySet<string> {
    const { queues } = usePrimeQueues();
    const problems = queue && queues ? queues[queue].problems : null;
    return useMemo(() => {
        if (!problems) return EMPTY_SET;
        return new Set(problems.filter((p) => p.handled).map((p) => p.orderId));
    }, [problems]);
}

/**
 * The chosen queue's rows are still on their way: the Prime link, the board
 * or the orders read has not answered yet (after a reload the queue is
 * restored before any of them). The list shows its loading rows, not
 * «nothing to fix».
 */
export function usePrimeQueuePending(queue: PrimeQueueId | null): boolean {
    const { connected, checked, queues } = usePrimeQueues();
    const { query } = useQueueRows(queue);
    if (queue === null) return false;
    if (!checked) return true;
    if (!connected) return false;
    return queues === null || query.isPending;
}

/** One read of the queue's orders by id, shared by the rows and the pending flag. */
function useQueueRows(queue: PrimeQueueId | null) {
    const { session, clientReady, tenantId } = useAuth();
    const { queues } = usePrimeQueues();
    const ids = queue && queues ? queues[queue].orderIds : EMPTY_IDS;
    // Keyed on the set, not the order: marking one handled re-sorts the queue
    // but needs no new read.
    const idSet = useMemo(() => [...ids].sort(), [ids]);
    const query = useQuery({
        queryKey: [...orderKeys.lists(), "prime-queue", tenantId, queue, idSet],
        enabled: queue !== null && queues !== null && !!session && clientReady && !!tenantId,
        staleTime: 15_000,
        placeholderData: keepPreviousData,
        queryFn: () => {
            if (!tenantId) throw new Error("No active tenant");
            return orderRepository.findByIds(tenantId, idSet);
        },
    });
    return { ids, query };
}

const EMPTY_IDS: readonly string[] = [];
const EMPTY_SET: ReadonlySet<string> = new Set();
