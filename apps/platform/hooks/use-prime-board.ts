"use client";

import { useMemo } from "react";
import { primeViewFromRow, usePrimeRows, type BoardRows, type PrimeBoardOrder } from "@/hooks/use-prime-shipments";
import { primeBoard, type PrimeBoard, type PrimeBoardParcel } from "@/lib/prime/board";
import type { PrimeShipmentView } from "@/lib/prime/chip-state";
import { primeCollectIqd } from "@/lib/prime/pay-placeholder";

export type { BoardRows, PrimeBoardOrder };

export interface PrimeBoardData {
    board: PrimeBoard;
    views: ReadonlyMap<string, PrimeShipmentView>;
    orders: ReadonlyMap<string, PrimeBoardOrder>;
    /** What Prime collects for each parcel (what we sent, else the order's COD amount; 0 where the driver pays the customer). */
    cash: ReadonlyMap<string, number>;
    /** The Prime payment that paid the store for a delivered parcel; absent until Prime pays it. */
    paidBy: ReadonlyMap<string, number>;
    /** When the shipments were read (ms). */
    readAt: number;
}

const wholeRows = (rows: BoardRows) => rows;

/**
 * The Prime page's data: every parcel out with Prime and today's, with the
 * order fields the page needs, laid out as the board (see lib/prime/board).
 * Read with the order cards' chips (usePrimeRows), so a resend or a status
 * change refreshes both.
 */
export function usePrimeBoard(enabled: boolean) {
    const query = usePrimeRows(enabled, wholeRows);

    const data = useMemo(() => (query.data ? boardData(query.data, query.dataUpdatedAt) : null), [query.data, query.dataUpdatedAt]);

    return { data, isPending: query.isPending, isError: query.isError, refetch: query.refetch };
}

/**
 * Every card and chip that reads the board shares one query result, so the
 * board is built once per read rather than once per observer.
 */
const boardCache = new WeakMap<BoardRows, PrimeBoardData>();

function boardData(rows: BoardRows, readAt: number): PrimeBoardData {
    const cached = boardCache.get(rows);
    if (cached && cached.readAt === readAt) return cached;
    const built = buildBoardData(rows, readAt);
    boardCache.set(rows, built);
    return built;
}

/**
 * The board from the parcels read. Each parcel's cash is primeCollectIqd: a
 * parcel where the driver pays the customer carries Prime's 1 IQD
 * placeholder on its receipt and counts 0 (Money N-04), so the page's cash
 * handed over today, on the road and delivered today holds no 1 IQD per
 * refund. Exported for its test.
 */
export function buildBoardData(rows: BoardRows, readAt: number): PrimeBoardData {
    const views = new Map<string, PrimeShipmentView>();
    const orders = new Map<string, PrimeBoardOrder>();
    const cash = new Map<string, number>();
    const paidBy = new Map<string, number>();
    const parcels: PrimeBoardParcel[] = [];
    for (const row of rows) {
        // Trashed orders are left out, as the list leaves them out.
        if (row.orders.deleted_at !== null) continue;
        const view = primeViewFromRow(row);
        const order = row.orders;
        const collect = primeCollectIqd(view.receiptAmountIqd, order);
        views.set(row.order_id, view);
        orders.set(row.order_id, order);
        cash.set(row.order_id, collect);
        if (row.payment_id != null) paidBy.set(row.order_id, row.payment_id);
        parcels.push({ orderId: row.order_id, orderStatus: order.status, view, cash: collect });
    }
    return { board: primeBoard(parcels, readAt), views, orders, cash, paidBy, readAt };
}
