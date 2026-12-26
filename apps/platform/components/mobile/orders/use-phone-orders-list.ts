"use client";

import { useEffect, useMemo } from "react";
import { useShallow } from "zustand/react/shallow";
import { useOrdersContext } from "@/components/providers/orders-provider";
import { usePrimeQueuePending, usePrimeQueues } from "@/hooks/use-prime-queues";
import { useStuckInTransit } from "@/hooks/use-stuck-in-transit";
import { useTenantHasOrders } from "@/hooks/use-tenant-has-orders";
import { useWaitingBeforePending } from "@/hooks/use-waiting-before";
import { orderMatchesRiskLevel } from "@/lib/order-filter-utils";
import { isScheduleDue } from "@/lib/order-format-utils";
import { countVisibility, listCountVisible } from "@/lib/orders/count-visibility";
import { mobilePreviewRows } from "@/lib/orders/list-preview";
import { hasPhonePicks, phoneOrdersList, type PhoneListPicks } from "@/lib/orders/phone-list";
import { perfTrace } from "@/lib/perf-trace";
import type { PrimeQueueId } from "@/lib/prime/queues";
import { useOrderStore } from "@/store/use-order-store";
import type { Order } from "@/types/order";

/** What stands where the orders go while there are none to show. */
export type PhoneOrdersGap =
    | { is: "loading" }
    | { is: "failed"; error: unknown; retry: () => void }
    /** A search that did not run: the line over the list says so, with its own retry. */
    | { is: "searchFailed" }
    /** The Prime queue has nothing left to do. */
    | { is: "queueDone"; queue: PrimeQueueId }
    /** Every order from before today is answered. */
    | { is: "waitingDone" }
    /** No order at all yet, none in these days, none that fits what was picked, or none that a search found. */
    | { is: "noOrders" | "period" | "noResults" | "notFound" };

export interface PhoneOrdersList {
    /** Every order of the list, as its counts and its file have it. */
    orders: Order[];
    /** How many they are; null while the whole list is not in. */
    listed: number | null;
    /** The rows to show: the list, or its newest rows while a wide window still loads (read-only, never counted). */
    rows: Order[];
    previewing: boolean;
    /** Null while there are rows. */
    gap: PhoneOrdersGap | null;
    /** The status tabs' numbers are not the length of the list each one opens. */
    countsHidden: boolean;
    /** How many orders the «مجدولة اليوم» and the risk tool open; null while that is not known. */
    dueTodayCount: number | null;
    riskCount: number | null;
}

/**
 * The phone's orders list: the shared list, narrowed by the phone's tools,
 * with every state it can be in. `narrowed`: something besides the days and the
 * status hides orders (useOrdersNarrowing).
 */
export function usePhoneOrdersList(narrowed: boolean): PhoneOrdersList {
    const {
        filteredOrders: listed,
        filters,
        countViewFacts,
        listCovered,
        listIsCurrent,
        listPreview,
        loading,
        ordersPending,
        isRefreshing,
        orderSearch,
        error,
        fetchOrders,
        getCustomerOrderCount,
    } = useOrdersContext();
    const { dueToday, duplicatesOnly, stuckOnly, primeQueue, waitingBefore } = useOrderStore(
        useShallow((state) => ({
            dueToday: state.filterDueToday,
            duplicatesOnly: state.filterDuplicatesOnly,
            stuckOnly: state.filterStuckTransit,
            primeQueue: state.primeQueue,
            waitingBefore: state.waitingBefore,
        })),
    );
    const { riskLevel } = filters;
    const stuck = useStuckInTransit({ enabled: stuckOnly });
    const prime = usePrimeQueues();
    const queuePending = usePrimeQueuePending(primeQueue);
    const waitingPending = useWaitingBeforePending(waitingBefore);
    const queueOpen = primeQueue !== null || waitingBefore;
    const hasAnyOrder = useTenantHasOrders();
    const searching = orderSearch.active;

    const picks = useMemo<PhoneListPicks>(() => ({ riskLevel, dueToday, duplicatesOnly, stuckOnly }), [riskLevel, dueToday, duplicatesOnly, stuckOnly]);
    const { stuckIds } = stuck;
    const orders = useMemo(
        () => phoneOrdersList(listed, picks, {
            rowsAre: searching ? "found" : queueOpen ? "queue" : "days",
            stuckIds: new Set(stuckIds),
            ordersOf: getCustomerOrderCount,
        }),
        [listed, picks, searching, queueOpen, stuckIds, getCustomerOrderCount],
    );

    // The head of a wide list fetch while the window loads (lib/orders/list-preview.ts).
    // Not with a pick on: over a part of the list it would show the wrong rows.
    const preview = useMemo(
        () => (!listPreview || hasPhonePicks(picks) ? null : mobilePreviewRows(listPreview.rows, listPreview.newestCutoff)),
        [listPreview, picks],
    );
    const previewing = preview !== null;
    useEffect(() => {
        if (!previewing) return;
        const frame = requestAnimationFrame(() => perfTrace.mark("orders:preview-paint"));
        return () => cancelAnimationFrame(frame);
    }, [previewing]);

    // The same rows and rules as the list each tool opens, so its number is that list's length.
    const due = useMemo(() => listed.filter((order) => isScheduleDue(order.status, order.scheduled_date)).length, [listed]);
    const risky = useMemo(() => listed.filter((order) => orderMatchesRiskLevel(order, riskLevel ?? "flagged")).length, [listed, riskLevel]);
    const visible = countVisibility({
        facts: countViewFacts,
        archived: false,
        columnFilter: false,
        riskLevel,
        duplicatesOnly,
        dueToday,
        stuckTransit: stuckOnly,
        queueOpen,
    });

    const rows = preview ?? orders;
    return {
        orders,
        listed: listCountVisible({ listCovered, searching }) ? orders.length : null,
        rows,
        previewing,
        gap: rows.length > 0 ? null : gapOf(),
        countsHidden: !visible.chips,
        dueTodayCount: visible.dueTodayBadge ? due : null,
        riskCount: visible.riskBadge ? risky : null,
    };

    function gapOf(): PhoneOrdersGap {
        if (searching) return orderSearch.failure ? { is: "searchFailed" } : { is: orderSearch.pending || !listIsCurrent ? "loading" : "notFound" };
        if (primeQueue !== null) {
            if (prime.failed) return { is: "failed", error: null, retry: prime.retry };
            return queuePending || !listIsCurrent ? { is: "loading" } : { is: "queueDone", queue: primeQueue };
        }
        if (waitingBefore) return { is: waitingPending || !listIsCurrent ? "loading" : "waitingDone" };
        if (error && !isRefreshing) return { is: "failed", error, retry: () => void fetchOrders() };
        if (stuckOnly && stuck.state === "failed") return { is: "failed", error: null, retry: stuck.retry };
        // Nothing is "no orders" while rows are still arriving.
        if (previewing || loading || ordersPending || isRefreshing || !listIsCurrent || (stuckOnly && stuck.state === "loading")) return { is: "loading" };
        if (narrowed) return { is: "noResults" };
        if (hasAnyOrder === false) return { is: "noOrders" };
        return { is: filters.dateFrom || filters.dateTo ? "period" : "noResults" };
    }
}
