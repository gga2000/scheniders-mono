"use client";

import { useCallback, useEffect, useMemo } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useAuth } from "@/components/auth/auth-provider";
import { orderSearchKeys } from "@/hooks/use-orders-query";
import { orderRepository } from "@/lib/repositories/order-repository";
import { MAX_SEARCH_RESULTS, parseOrderSearchTerm } from "@/lib/order-server-search";
import { loadFailureKind, type LoadFailureKind } from "@/lib/load-failure";
import { reportOrderError } from "@/lib/order-telemetry";
import { useNetworkStatus } from "@/hooks/use-network-status";
import type { Order } from "@/types/order";

const EMPTY: Order[] = [];

/**
 * Keyed under `orderKeys.lists()` on purpose: list mutations cancel that
 * prefix, a failed delta invalidates it, and the catch-up after a status
 * change marks the search stale — so a status changed from a search result
 * refreshes the result too. Defined in use-orders-query (see there).
 */
export { orderSearchKeys };

export interface ServerOrderSearch {
    /** True when the term is long enough to search; the list should show `orders`. */
    active: boolean;
    /** Ranked matches across every date and status, archived included, trashed excluded. */
    orders: Order[];
    /** A request for the current term is on its way and has not answered yet. */
    pending: boolean;
    isFetching: boolean;
    error: Error | null;
    /**
     * Why there is no answer, for the copy. "network" means the user's
     * connection: a request that failed on it, or one that cannot leave while
     * the browser is offline (it goes by itself once the connection is back).
     */
    failure: LoadFailureKind | null;
    /** Runs the current search again (after a failure). */
    retry: () => void;
}

/**
 * Server-side order search for a term (already debounced by the caller).
 *
 * `liveOrders` are the rows the page holds for its window. A match that is also
 * one of those is shown as the live copy: realtime and optimistic updates patch
 * the live copy, so a status changed from a search result shows at once instead
 * of after the search refetches.
 */
export function useServerOrderSearch(
    term: string | null | undefined,
    { limit = MAX_SEARCH_RESULTS, liveOrders }: { limit?: number; liveOrders?: readonly Order[] } = {},
): ServerOrderSearch {
    const { session, clientReady, tenantId } = useAuth();
    const parsed = useMemo(() => parseOrderSearchTerm(term), [term]);
    const text = parsed?.text ?? "";

    const query = useQuery({
        queryKey: orderSearchKeys.term(text, limit),
        queryFn: () => {
            if (!tenantId) throw new Error("No active tenant");
            return orderRepository.search(tenantId, text, limit);
        },
        enabled: parsed !== null && !!session && clientReady && !!tenantId,
        staleTime: 15_000,
        gcTime: 60_000,
        // Keep the previous term's matches on screen while the next term loads,
        // rather than flashing an empty list between keystrokes.
        placeholderData: keepPreviousData,
    });

    const { refetch } = query;
    // Stable, so the orders context that carries it does not change every render.
    const retry = useCallback(() => void refetch(), [refetch]);
    const online = useNetworkStatus();
    const unanswered = parsed !== null && (query.isPending || query.isPlaceholderData);
    // Offline, a request is not sent and does not fail: it waits. Left as
    // "pending", the search showed its spinner for good and never said why.
    const waitsForNetwork = unanswered && query.fetchStatus === "paused";
    const failure = query.error ? loadFailureKind(query.error, online) : waitsForNetwork ? "network" : null;

    // A server-side failure is ours to fix, so it goes to Sentry; a dropped
    // connection is not, and would only bury real failures. Reported once per
    // failed search (after the client's retries), not once per attempt.
    useEffect(() => {
        if (query.error && failure === "server") {
            reportOrderError(query.error, { operation: "search", tenantId, extra: { termLength: text.length } });
        }
    }, [query.error, failure, tenantId, text.length]);

    const orders = useMemo(() => {
        // The previous term's matches are held only while this term's are on their way.
        if (!parsed || !query.data || waitsForNetwork) return EMPTY;
        if (!liveOrders || liveOrders.length === 0) return query.data;
        const live = new Map<string, Order>();
        for (const o of liveOrders) live.set(o.id, o);
        return query.data.map((match) => live.get(match.id) ?? match);
    }, [parsed, query.data, waitsForNetwork, liveOrders]);

    return {
        active: parsed !== null,
        orders,
        pending: unanswered && !waitsForNetwork,
        isFetching: query.isFetching,
        error: query.error,
        failure,
        retry,
    };
}
