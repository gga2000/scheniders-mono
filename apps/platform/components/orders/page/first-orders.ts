"use client";

import { useEffect, useLayoutEffect } from "react";
import { useAuth } from "@/components/auth/auth-provider";
import { PAINT_ORDERS_GLOBAL } from "@/lib/boot/orders";

declare global {
    interface Window {
        /** Left by the head script (lib/boot/script.ts): draws the first orders, once read, for the user and shop it is told. */
        [PAINT_ORDERS_GLOBAL]?: (userId: string | null, tenantId: string | null) => void;
    }
}

/**
 * Keeps the first orders' text in the loading outlines when React draws them
 * anew. Once the page knows who is signed in, another user's or shop's text
 * is taken out.
 */
export function usePaintFirstOrders(): void {
    const { user, tenantId } = useAuth();
    const userId = user?.id ?? null;
    useLayoutEffect(() => {
        window[PAINT_ORDERS_GLOBAL]?.(userId, tenantId);
    }, [userId, tenantId]);
}

/** Once the list is on screen, outlines drawn later wait for another list, so they stay grey. */
export function useDropFirstOrders(listShown: boolean): void {
    useEffect(() => {
        if (listShown) delete window[PAINT_ORDERS_GLOBAL];
    }, [listShown]);
}
