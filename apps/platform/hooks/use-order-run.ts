"use client";

import { useEffect, useEffectEvent, useLayoutEffect, useMemo, useRef, useState } from "react";
import { queryOptions, skipToken, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/components/auth/auth-provider";
import { useOrdersListSettledOnce } from "@/hooks/orders-list-coverage";
import { resolveStaleContacted } from "@/hooks/use-auto-no-response";
import { useLanguage } from "@/hooks/use-language";
import { wholeOrderQuery } from "@/hooks/use-open-order";
import type { StatusUpdateResult } from "@/hooks/use-order-details-state";
import { orderRunKeys } from "@/hooks/use-orders-query";
import { toast } from "@/hooks/use-toast";
import {
    answerOrder,
    dropOrder,
    dueCalls,
    noteAnswer,
    orderAfter,
    putAside,
    restOfRun,
    runOver,
    startRun,
    takeBack,
    type OrderRun,
    type RunStatus,
} from "@/lib/orders/order-run";
import { orderRepository } from "@/lib/repositories/order-repository";
import { useOrderStore } from "@/store/use-order-store";
import type { Order } from "@/types/order";

const NONE: Order[] = [];

/** Every order that waits for a call in `status`, whatever day it arrived. */
export function waitingOrdersQuery(tenantId: string, status: RunStatus) {
    return queryOptions({
        queryKey: orderRunKeys.waiting(tenantId, status),
        queryFn: async () => resolveStaleContacted(await orderRepository.findWaiting(tenantId, status)),
        staleTime: 60_000,
    });
}

/** `listed`, and the rows of `waiting` it does not hold: the list's copy is the live one. */
function withWaiting(listed: Order[], waiting: readonly Order[]): Order[] {
    if (waiting.length === 0) return listed;
    const ids = new Set(listed.map((order) => order.id));
    return [...listed, ...waiting.filter((order) => !ids.has(order.id))];
}

/**
 * Orders one after another (lib/orders/order-run.ts) on the phone's orders
 * page. `listed` is the loaded list, which holds only the days the merchant
 * picked; the orders waiting in `watch` are read on their own, across every
 * day, so the count before a run and the run itself are the same orders.
 */
export function useOrderRun(listed: Order[], watch: RunStatus | null) {
    const { t } = useLanguage();
    const { tenantId } = useAuth();
    const queryClient = useQueryClient();
    const [run, setRun] = useState<OrderRun | null>(null);
    // The run's orders as they were when it started, so none can go missing under the merchant.
    const [held, setHeld] = useState<Order[]>(NONE);
    const [starting, setStarting] = useState(false);

    const status = run?.status ?? watch;
    // Not needed for the first card: waits for the list.
    const listSettled = useOrdersListSettledOnce();
    const { data: waiting } = useQuery({
        ...waitingOrdersQuery(tenantId ?? "", status ?? "new"),
        enabled: tenantId !== null && status !== null && listSettled,
        // Coming back from a phone call must not re-read the orders under an open run.
        refetchOnWindowFocus: run === null,
        refetchOnReconnect: run === null,
    });
    const { data: counted } = useQuery<number>({ queryKey: orderRunKeys.counted(tenantId ?? "", watch ?? "new"), queryFn: skipToken });

    /** The list's orders and the waiting ones from other days. */
    const known = useMemo(() => {
        const live = withWaiting(listed, waiting ?? NONE);
        return run ? withWaiting(live, held) : live;
    }, [listed, waiting, run, held]);
    const byId = useMemo(() => new Map(known.map((order) => [order.id, order])), [known]);

    // An Undo pressed on a toast, or a save that comes back, runs in the render it was made in.
    const latest = useRef({ run, listed, byId });
    useLayoutEffect(() => {
        latest.current = { run, listed, byId };
    });
    const statusOf = (id: string) => latest.current.byId.get(id)?.status;
    const put = (changed: OrderRun | null) => {
        // One order alone is done when it is answered: there is nothing to sum up.
        const next = changed?.openId === null && changed.ids.length === 1 ? null : changed;
        latest.current.run = next;
        setRun(next);
    };
    const step = (change: (current: OrderRun) => OrderRun | null) => {
        if (latest.current.run) put(change(latest.current.run));
    };
    const begin = (next: OrderRun, rows: Order[]) => {
        setHeld(rows);
        put(next);
    };

    /** Open every order waiting in `kind`, one after another. */
    const start = async (kind: RunStatus) => {
        if (!tenantId) return;
        setStarting(true);
        try {
            const fetched = await queryClient.fetchQuery({ ...waitingOrdersQuery(tenantId, kind), staleTime: 15_000 });
            const rows = withWaiting(latest.current.listed, fetched);
            const next = startRun(kind, rows);
            if (next) begin(next, rows);
            else toast.success(t("phone.run.none"));
        } catch (error) {
            console.error("The orders waiting for a call could not be read:", error);
            toast.error(t("phone.run.loadFailed"));
        } finally {
            setStarting(false);
        }
    };

    // Home's «ابدأ» asked for one before this page was open.
    const requested = useOrderStore((state) => state.orderRunRequest);
    const startRequested = useEffectEvent(() => {
        const { orderRunRequest, requestOrderRun } = useOrderStore.getState();
        if (!orderRunRequest) return;
        requestOrderRun(null);
        void start(orderRunRequest);
    });
    useEffect(() => {
        if (requested && tenantId) startRequested(); // eslint-disable-line react-hooks/set-state-in-effect -- the ask was left in the store by another page
    }, [requested, tenantId]);

    /** Save a status with `write`, and let the run follow it: on to the next order at once, and back if it was not saved. */
    const follow = async (id: string, next: Order["status"], write: () => Promise<StatusUpdateResult>): Promise<StatusUpdateResult> => {
        const before = latest.current.run?.answers[id];
        step((current) => answerOrder(current, id, next, statusOf));
        const result = await write();
        if (!result.success && !result.superseded) step((current) => takeBack(current, id, before, statusOf));
        return result;
    };

    const nextId = run ? orderAfter(run, (id) => byId.get(id)?.status) : null;
    useEffect(() => {
        if (nextId) void queryClient.prefetchQuery(wholeOrderQuery(nextId));
    }, [nextId, queryClient]);

    /** Go over what still waits once the run is through. */
    const again = () => {
        const { run: current, byId: rows } = latest.current;
        if (!current) return;
        const rest = restOfRun(current, [...rows.values()]);
        const next = runOver(current.status, rest);
        if (next) begin(next, rest);
    };

    const due = useMemo(() => {
        if (!watch) return null;
        return waiting ? dueCalls(watch, known).length : counted ?? null;
    }, [watch, waiting, known, counted]);

    return {
        run,
        starting,
        known,
        /** The order the run has open. */
        openOrder: run?.openId ? byId.get(run.openId) ?? null : null,
        /** How many orders in `watch` a run would open now; null until they are counted, by the server with the first list or from the orders read here. */
        due,
        /** Once the run is through: what still waits. */
        rest: useMemo(() => (run && run.openId === null ? restOfRun(run, known) : NONE), [run, known]),
        start,
        follow,
        /** A status the open order got without the merchant being done with it. */
        note: (id: string, next: Order["status"]) => step((current) => noteAnswer(current, id, next)),
        skip: () => step((current) => putAside(current, statusOf)),
        /** An order that was deleted. */
        drop: (id: string) => step((current) => {
            const next = dropOrder(current, id, statusOf);
            return next.ids.length > 0 ? next : null;
        }),
        again,
        end: () => put(null),
        /** The window of order `id` was closed: the run ends, unless it has moved on from that order by itself. */
        leave: (id: string) => step((current) => (current.openId === id ? null : current)),
    };
}
