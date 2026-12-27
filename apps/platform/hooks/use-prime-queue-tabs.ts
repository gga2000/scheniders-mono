"use client";

import { useEffect } from "react";
import { usePrimeQueues } from "@/hooks/use-prime-queues";
import type { PrimeQueueId } from "@/lib/prime/queues";
import { useOrderStore } from "@/store/use-order-store";

export interface PrimeQueueTab {
    id: PrimeQueueId;
    /** The list shows this queue. */
    on: boolean;
    /** Parcels nobody has handled yet, whatever day the list shows; null until read. */
    waiting: number | null;
    /** Opens the queue across every date, or closes it. */
    toggle: () => void;
}

/**
 * «معالجة» and «راجع» in the orders status row: the Prime parcels that need
 * someone, and the ones coming back. None for a shop without a switched-on
 * Prime link. The counts come from the Prime board, not the list, so the
 * list's count rules never hide them.
 */
export function usePrimeQueueTabs(): PrimeQueueTab[] {
    const { connected, checked, queues } = usePrimeQueues();
    const active = useOrderStore((s) => s.primeQueue);
    const setActive = useOrderStore((s) => s.setPrimeQueue);
    // A queue kept from the last visit, on a store whose Prime link is off now: back to the normal list.
    useEffect(() => {
        if (checked && !connected && active !== null) setActive(null);
    }, [checked, connected, active, setActive]);
    if (!connected) return [];
    return (["fix", "back"] as const).map((id) => ({
        id,
        on: active === id,
        waiting: queues ? queues[id].waiting : null,
        toggle: () => setActive(active === id ? null : id),
    }));
}
