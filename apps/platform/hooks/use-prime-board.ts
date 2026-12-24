"use client";

import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import { useAuth } from "@/components/auth/auth-provider";
import { PRIME_VIEW_COLUMNS, primeShipmentRowSchema, primeShipmentsKey, primeViewFromRow } from "@/hooks/use-prime-shipments";
import { supabase } from "@/lib/supabase";
import { fetchAllPages } from "@/lib/repositories/fetch-all-pages";
import { baghdadDayKey, baghdadDayStart } from "@/lib/order-window";
import { primeBoard, type PrimeBoard, type PrimeBoardParcel } from "@/lib/prime/board";
import type { PrimeShipmentView } from "@/lib/prime/chip-state";
import { primeCollectIqd } from "@/lib/prime/pay-placeholder";
import type { Order } from "@/types/order";

/** Same window as the status sync and the order cards. */
const LOOKBACK_DAYS = 60;
const REFRESH_MS = 60_000;

const ORDER_COLUMNS = "id, order_id, customer_name, city, governorate_code, phone, status, price, delivery_fee, discount_amount, payment_status, address_details, is_return, is_replacement";

/** The order fields the Prime page shows and the parcel panel (resend form) edits. */
export type PrimeBoardOrder = Pick<
    Order,
    | "id" | "order_id" | "customer_name" | "city" | "governorate_code" | "phone" | "price" | "delivery_fee" | "discount_amount" | "payment_status"
    | "address_details" | "is_return" | "is_replacement"
> & { status: string };

const absent = <T>(v: T | null) => v ?? undefined;

const orderSchema = z.object({
    id: z.string(),
    order_id: z.string(),
    customer_name: z.string().nullable().transform((v) => v ?? ""),
    city: z.string().nullable().transform(absent),
    governorate_code: z.string().nullable().transform(absent),
    phone: z.string().nullable().transform((v) => v ?? ""),
    status: z.string(),
    price: z.coerce.number().nullable().transform((v) => v ?? 0),
    delivery_fee: z.coerce.number().nullable().transform(absent),
    discount_amount: z.coerce.number().nullable().transform(absent),
    payment_status: z.enum(["pending", "cod", "prepaid", "partial", "paid"]),
    address_details: z.string().nullable().transform(absent),
    // A refund collects nothing at the door (lib/order-money doorCashAmounts).
    is_return: z.boolean().nullable().transform((v) => v ?? false),
    is_replacement: z.boolean().nullable().transform((v) => v ?? false),
}) satisfies z.ZodType<PrimeBoardOrder>;

const boardRowSchema = primeShipmentRowSchema.extend({ payment_id: z.coerce.number().nullish(), orders: orderSchema });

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

async function fetchBoardRows(tenantId: string) {
    const since = new Date(Date.now() - LOOKBACK_DAYS * 86_400_000).toISOString();
    const today = new Date(baghdadDayStart(baghdadDayKey(Date.now()))).toISOString();
    const select = `${PRIME_VIEW_COLUMNS}, payment_id, orders!inner(${ORDER_COLUMNS})`;
    // Open parcels (and the ones Prime cancelled), plus whatever moved or was
    // handed over today. Trashed orders are left out, as the list leaves them
    // out; every page is read, since the API stops at 1000 rows without an error.
    const [open, todays] = await Promise.all([
        fetchAllPages<unknown>((from, to) =>
            supabase.from("prime_shipments").select(select).eq("tenant_id", tenantId).is("orders.deleted_at", null)
                .in("orders.status", ["confirmed", "in_transit", "cancelled"]).gte("sent_at", since).order("id").range(from, to),
        ),
        fetchAllPages<unknown>((from, to) =>
            supabase.from("prime_shipments").select(select).eq("tenant_id", tenantId).is("orders.deleted_at", null)
                .or(`sent_at.gte.${today},status_changed_at.gte.${today}`).order("id").range(from, to),
        ),
    ]);
    const byOrder = new Map<string, z.infer<typeof boardRowSchema>>();
    for (const row of z.array(boardRowSchema).parse([...open, ...todays])) byOrder.set(row.order_id, row);
    return [...byOrder.values()];
}

/**
 * The Prime page's data: every parcel out with Prime and today's, with the
 * order fields the page needs, laid out as the board (see lib/prime/board).
 * Keyed under the Prime shipments key, so a resend or a status change
 * refreshes it with the order cards.
 */
export function usePrimeBoard(enabled: boolean) {
    const { session, clientReady, tenantId } = useAuth();
    const query = useQuery({
        queryKey: [...primeShipmentsKey(tenantId), "board"],
        enabled: enabled && !!session && clientReady && !!tenantId,
        staleTime: 30_000,
        refetchInterval: REFRESH_MS,
        queryFn: () => {
            if (!tenantId) throw new Error("No active tenant");
            return fetchBoardRows(tenantId);
        },
    });

    const data = useMemo(() => (query.data ? boardData(query.data, query.dataUpdatedAt) : null), [query.data, query.dataUpdatedAt]);

    return { data, isPending: query.isPending, isError: query.isError, refetch: query.refetch };
}

export type BoardRows = Awaited<ReturnType<typeof fetchBoardRows>>;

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
