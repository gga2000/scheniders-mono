"use client";

import { useMemo } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useAuth } from "@/components/auth/auth-provider";
import { orderRepository } from "@/lib/repositories/order-repository";
import { supabase } from "@/lib/supabase";
import { parcelsById, readCashOnTheRoad, type PrimeHeld, type RoadParcel } from "@/lib/finance/cash-on-the-road";
import { baghdadDayKey, windowFromDateFilter } from "@/lib/order-window";
import type { Order } from "@/types/order";

/** The cash tab charts the last 30 days whatever period is picked. */
const CASH_LOOKBACK_DAYS = 29;
const DAY_MS = 24 * 60 * 60 * 1000;

interface FinanceOrdersRange {
    start: Date;
    end: Date;
    compareStart?: Date | null;
}

/**
 * The orders the finances page computes from: the picked period, its compare
 * period and the cash tab's 30 days, read from the server on their own.
 *
 * The order book (`useOrdersContext`) holds ONE date window, the one the
 * merchant last filtered the Orders page to (Today by default). Finances used
 * to read it, so "Last 30 days" reported whatever that window happened to hold
 * — audit ORD-2 measured 108,810,650 IQD cash collected against 0 under a
 * one-day window. This query is keyed by its own days and never touches the book.
 */
export function useFinanceOrders({ start, end, compareStart }: FinanceOrdersRange) {
    const { tenantId } = useAuth();

    const { fromDay, toDay } = useMemo(() => {
        const now = Date.now();
        const earliest = Math.min(start.getTime(), compareStart?.getTime() ?? Infinity, now - CASH_LOOKBACK_DAYS * DAY_MS);
        return { fromDay: baghdadDayKey(earliest), toDay: baghdadDayKey(Math.max(end.getTime(), now)) };
    }, [start, end, compareStart]);

    const query = useQuery({
        queryKey: ["finance-orders", tenantId, fromDay, toDay],
        queryFn: async (): Promise<Order[]> => {
            if (!tenantId) throw new Error("No active tenant");
            const [placed, refundsPaid, returnsOpen] = await Promise.all([
                orderRepository.findWindow(tenantId, windowFromDateFilter(fromDay, toDay), { withRisk: false }),
                orderRepository.findRefundsPaidBetween(tenantId, fromDay, toDay),
                orderRepository.findOpenReturns(tenantId),
            ]);
            // A refund paid in the range but created before it is filed on its
            // payment day, so it has to be read even though the window misses it.
            // An open return is owed now, whatever day it was made.
            return [...new Map([...placed, ...refundsPaid, ...returnsOpen].map((o) => [o.id, o])).values()];
        },
        enabled: !!tenantId,
        // A new period keeps the old rows on screen instead of blanking the page.
        placeholderData: keepPreviousData,
        staleTime: 60_000,
    });

    return {
        orders: query.data ?? EMPTY,
        loading: query.isPending,
        error: query.error ? (query.error instanceof Error ? query.error.message : "Failed to load orders") : null,
    };
}

const EMPTY: Order[] = [];

interface OnTheRoad {
    orders: Order[];
    parcels: RoadParcel[];
    primeHeld: PrimeHeld;
}

const NO_PRIME_HELD: PrimeHeld = { parcels: 0, collected: 0, fee: 0 };
const NO_ROAD: OnTheRoad = { orders: EMPTY, parcels: [], primeHeld: NO_PRIME_HELD };

/** The statuses whose rows come from the whole shop, not from the picked period. */
const SHOP_WIDE: ReadonlySet<Order["status"]> = new Set<Order["status"]>(["confirmed", "in_transit"]);

/**
 * The shop's open orders now, whatever day they were placed: its parcels on
 * the road with the order row behind each, and every confirmed order still
 * waiting to ship. The period read above stops at its first day, so it holds
 * neither a parcel out for 40 days nor a confirmed order from 40 days ago.
 *
 * Which parcels are on the road, what each still has to collect and how long
 * it has been out come from get_cash_on_the_road, the rule the Finances strip
 * reads too (audit E-01): a parcel Prime delivered or is bringing back, one a
 * confirmed courier payment paid, and a «confirmed» order that never shipped
 * are not on it, and a prepaid one has 0 to collect. What Prime holds for the
 * parcels it delivered comes with it (`primeHeld`).
 */
export function useOnTheRoadOrders() {
    const { tenantId } = useAuth();
    const query = useQuery({
        queryKey: ["finance-orders", tenantId, "on-the-road"],
        queryFn: async (): Promise<OnTheRoad> => {
            if (!tenantId) throw new Error("No active tenant");
            const [road, confirmed] = await Promise.all([
                readCashOnTheRoad(supabase, tenantId),
                orderRepository.findConfirmedForFinances(tenantId),
            ]);
            const onTheRoad = await orderRepository.findOnTheRoad(tenantId, road.parcels.map((p) => p.id));
            return { orders: [...onTheRoad, ...confirmed], parcels: road.parcels, primeHeld: road.prime_held };
        },
        enabled: !!tenantId,
        staleTime: 60_000,
    });
    const data = query.data ?? NO_ROAD;
    const parcels = useMemo(() => parcelsById(data.parcels), [data.parcels]);
    return {
        orders: data.orders,
        parcels,
        primeHeld: data.primeHeld,
        loading: query.isPending,
        error: query.error ? (query.error instanceof Error ? query.error.message : "Failed to load orders") : null,
    };
}

/**
 * The period's orders with their in-transit and confirmed ones swapped for the
 * shop's: delivered, refused and refund rows stay as the period read them,
 * every in-transit figure comes from the one road, and «مؤكد · بعده ما انشحن»
 * counts every confirmed order the shop has, not the period's only (#1653).
 */
export function withOnTheRoad(orders: readonly Order[], shopOpen: readonly Order[]): Order[] {
    const settled = orders.filter((o) => !SHOP_WIDE.has(o.status));
    const seen = new Set(settled.map((o) => o.id));
    return [...settled, ...shopOpen.filter((o) => !seen.has(o.id))];
}
