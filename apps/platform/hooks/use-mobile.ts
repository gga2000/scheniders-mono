"use client";

import { useCallback, useSyncExternalStore } from "react";

function onResize(notify: () => void): () => void {
    window.addEventListener("resize", notify);
    return () => window.removeEventListener("resize", notify);
}

/** The server cannot measure a screen: the page it sends is the wide one. */
const onServer = () => false;

/**
 * Whether the window is a phone's: narrower than 768px (md in Tailwind).
 *
 * What mounts after the page has loaded, a route or a window, gets the right
 * answer in its first render, so a phone never builds the wide version of it
 * first. Only the page the server sent starts as the wide one.
 */
export function useIsMobile(breakpoint: number = 768): boolean {
    const isNarrow = useCallback(() => window.innerWidth < breakpoint, [breakpoint]);
    return useSyncExternalStore(onResize, isNarrow, onServer);
}
