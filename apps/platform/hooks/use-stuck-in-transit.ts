"use client";

import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/components/auth/auth-provider";
import { orderKeys } from "@/hooks/use-orders-query";
import { useOrdersListSettledOnce } from "@/hooks/orders-list-coverage";
import { supabase } from "@/lib/supabase";
import { stuckOrderIds } from "@/lib/orders/stuck-in-transit";
import { readInTransitSince } from "@/lib/orders/stuck-in-transit-read";

export interface StuckInTransit {
    /** When each live in-transit order entered that status. */
    since: ReadonlyMap<string, string>;
    /** Orders in transit STUCK_TRANSIT_DAYS+ days, oldest first. */
    stuckIds: readonly string[];
}

interface StuckInTransitOptions {
    /** False while nothing on screen needs the answer. */
    enabled?: boolean;
    /** Wait until the orders list is in, so this read does not race its first rows. False on a page without that list. */
    afterList?: boolean;
}

export interface StuckInTransitRead extends StuckInTransit {
    /** "loading" until the first answer; an earlier answer stands through a later failure. */
    state: "loading" | "ready" | "failed";
    retry: () => void;
}

const EMPTY: StuckInTransit = { since: new Map(), stuckIds: [] };

async function fetchStuckInTransit(tenantId: string): Promise<StuckInTransit> {
    const since = await readInTransitSince(supabase, tenantId);
    return { since, stuckIds: stuckOrderIds(since) };
}

/**
 * Every in-transit order across all dates, with how long it has been out.
 *
 * Queried on its own because the list loads only the chosen date window
 * (today by default), and a stuck order is by definition an old one. Keyed
 * under `orderKeys.lists()` so a status change, which invalidates that prefix,
 * drops a delivered order out of the stuck list.
 */
export function useStuckInTransit({ enabled = true, afterList = true }: StuckInTransitOptions = {}): StuckInTransitRead {
    const { session, clientReady, tenantId } = useAuth();
    const listSettled = useOrdersListSettledOnce();
    const { data, isError, refetch } = useQuery({
        queryKey: [...orderKeys.lists(), "stuck-in-transit", tenantId],
        queryFn: () => {
            if (!tenantId) throw new Error("No active tenant");
            return fetchStuckInTransit(tenantId);
        },
        enabled: enabled && !!session && clientReady && !!tenantId && (listSettled || !afterList),
        staleTime: 60_000,
    });
    return { ...(data ?? EMPTY), state: data ? "ready" : isError ? "failed" : "loading", retry: () => void refetch() };
}
