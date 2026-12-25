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
export function useStuckInTransit(): StuckInTransit {
    const { session, clientReady, tenantId } = useAuth();
    // Not needed for the first card: waits for the list (see useOrdersListSettledOnce).
    const listSettled = useOrdersListSettledOnce();
    const { data } = useQuery({
        queryKey: [...orderKeys.lists(), "stuck-in-transit", tenantId],
        queryFn: () => {
            if (!tenantId) throw new Error("No active tenant");
            return fetchStuckInTransit(tenantId);
        },
        enabled: !!session && clientReady && !!tenantId && listSettled,
        staleTime: 60_000,
    });
    return data ?? EMPTY;
}
