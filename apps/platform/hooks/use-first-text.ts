"use client";

import { useEffect, useLayoutEffect } from "react";
import { useAuth } from "@/components/auth/auth-provider";
import { PAINT_FIRST_GLOBAL } from "@/lib/boot/first-text";

declare global {
    interface Window {
        /** Left by the head script (lib/boot/script.ts): draws the page's first text, once read, for the user and shop it is told. */
        [PAINT_FIRST_GLOBAL]?: (userId: string | null, tenantId: string | null) => void;
    }
}

/**
 * Keeps the first text (lib/boot/first-text.ts) in the loading outlines when
 * React draws them anew. Once the page knows who is signed in, another user's
 * or shop's text is taken out.
 */
export function usePaintFirstText(): void {
    const { user, tenantId } = useAuth();
    const userId = user?.id ?? null;
    useLayoutEffect(() => {
        window[PAINT_FIRST_GLOBAL]?.(userId, tenantId);
    }, [userId, tenantId]);
}

/** Once the real content is on screen, outlines drawn later wait for something else, so they stay grey. */
export function useDropFirstText(shown: boolean): void {
    useEffect(() => {
        if (shown) delete window[PAINT_FIRST_GLOBAL];
    }, [shown]);
}
