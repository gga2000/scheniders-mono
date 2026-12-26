"use client";

import { useEffect, useLayoutEffect, useState } from "react";
import { useAuth } from "@/components/auth/auth-provider";
import { PAINT_FIRST_GLOBAL, type FirstPage } from "@/lib/boot/first-text";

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

/**
 * Whether the page's outlines showed their text just before this component first
 * drew. Its figures were then already read once and should stand, not count up
 * from 0 again. Only for components drawn in the browser, after the outlines.
 */
export function useFirstTextWasShown(page: FirstPage): boolean {
    const [shown] = useState(() => document.querySelector(`[data-first="${page}"][data-filled]`) !== null);
    return shown;
}

/**
 * Whether a phone page is still opening: from its first draw until it is not
 * `loading` for the first time. Its outlines hold the first text meanwhile;
 * what loads later (other days, a search) is not an opening and stays grey.
 */
export function useOpening(loading: boolean): boolean {
    const [opened, setOpened] = useState(!loading);
    if (!opened && !loading) setOpened(true);
    const opening = loading && !opened;
    usePaintFirstText();
    useDropFirstText(!opening);
    return opening;
}
