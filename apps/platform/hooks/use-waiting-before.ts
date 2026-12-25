"use client";

import { useMemo } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useAuth } from "@/components/auth/auth-provider";
import { useOrdersListSettledOnce } from "@/hooks/orders-list-coverage";
import { orderKeys } from "@/hooks/use-orders-query";
import { useBaghdadDay } from "@/hooks/use-quiet-moment";
import { orderRepository } from "@/lib/repositories/order-repository";
import { stillWaits, type WaitingOrder } from "@/lib/orders/waiting-before";
import { sideRead } from "@/lib/side-read";
import type { Order } from "@/types/order";

const NONE: readonly WaitingOrder[] = [];
const NO_ROWS: readonly Order[] = [];

/**
 * The orders from before today that wait for the shop (lib/orders/waiting-before.ts).
 * Keyed under `orderKeys.lists()`: a change made anywhere on the page is
 * written into every cached list with that row (`patchRow`), so the number
 * drops as soon as the server has answered.
 */
function useWaitingRead(enabled: boolean) {
    const { session, clientReady, tenantId } = useAuth();
    // Not needed for the first card: waits for the list (see useOrdersListSettledOnce).
    const listSettled = useOrdersListSettledOnce();
    const today = useBaghdadDay();
    const query = useQuery({
        queryKey: [...orderKeys.lists(), "waiting-before", tenantId, today],
        queryFn: () => {
            if (!tenantId) throw new Error("No active tenant");
            return sideRead("waitingBefore", tenantId);
        },
        enabled: enabled && !!session && clientReady && !!tenantId && listSettled,
        staleTime: 60_000,
    });
    return { query, today };
}

/** How many wait, for the line above the list. */
export function useWaitingBeforeCount(): number {
    const { query: { data }, today } = useWaitingRead(true);
    return useMemo(() => (data ?? NONE).filter((o) => stillWaits(o, today)).length, [data, today]);
}

/** One read of the waiting orders by id, shared by the rows and the pending flag. */
function useWaitingRows(open: boolean) {
    const { session, clientReady, tenantId } = useAuth();
    const { query: read, today } = useWaitingRead(open);
    const waiting = open ? read.data ?? NONE : NONE;
    // Every id of the last read, settled since or not: answering one order
    // needs no new read of the rest.
    const idSet = useMemo(() => waiting.map((o) => o.id).sort(), [waiting]);
    const rows = useQuery({
        queryKey: [...orderKeys.lists(), "waiting-before-rows", tenantId, idSet],
        enabled: idSet.length > 0 && !!session && clientReady && !!tenantId,
        staleTime: 15_000,
        placeholderData: keepPreviousData,
        queryFn: () => {
            if (!tenantId) throw new Error("No active tenant");
            return orderRepository.findByIds(tenantId, idSet);
        },
    });
    return { waiting, read, rows, today };
}

export interface WaitingBeforeList {
    /** The orders still waiting, newest first; null while their list is closed. */
    shown: Order[] | null;
    /** Every order the open list has read, answered since or not. */
    read: readonly Order[];
}

/**
 * The waiting orders while their list is open. They replace the window's rows,
 * as a Prime queue does. A row the list already holds is shown as the live copy.
 */
export function useWaitingBeforeList(open: boolean, liveOrders: readonly Order[]): WaitingBeforeList {
    const { waiting, rows, today } = useWaitingRows(open);
    return useMemo(() => {
        if (!open) return { shown: null, read: NO_ROWS };
        const live = new Map(liveOrders.map((o) => [o.id, o]));
        const fetched = new Map((rows.data ?? []).map((o) => [o.id, o]));
        const read = waiting
            .map(({ id }) => live.get(id) ?? fetched.get(id))
            .filter((o): o is Order => o !== undefined);
        return { shown: read.filter((o) => stillWaits(o, today)), read };
    }, [open, liveOrders, waiting, rows.data, today]);
}

/** The open list's orders are still on their way: placeholders, not «all answered». */
export function useWaitingBeforePending(open: boolean): boolean {
    const { waiting, read, rows } = useWaitingRows(open);
    if (!open) return false;
    return read.isPending || (waiting.length > 0 && rows.isPending);
}
