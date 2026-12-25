"use client";

import { createContext, useCallback, useContext, useSyncExternalStore } from "react";

const SentToPhone = createContext(false);
/** True around a page the server draws for a phone (components/layout/phone-route.tsx). */
export const SentToPhoneProvider = SentToPhone.Provider;

/** Whether this page came from the server already drawn for a phone. */
export function useSentToPhone(): boolean {
    return useContext(SentToPhone);
}

/** A window narrower than this is a phone's (md in Tailwind). */
const PHONE_WIDTH = 768;

function onResize(notify: () => void): () => void {
    window.addEventListener("resize", notify);
    return () => window.removeEventListener("resize", notify);
}

/**
 * Whether the window is a phone's: narrower than 768px (md in Tailwind).
 *
 * What mounts after the page has loaded, a route or a window, gets the right
 * answer in its first render, so a phone never builds the wide version of it
 * first. The server cannot measure a screen: the page it sends starts as the
 * wide one, unless it is one of the phone's own (lib/phone-route.ts).
 */
export function useIsMobile(breakpoint: number = PHONE_WIDTH): boolean {
    const sentToPhone = useSentToPhone();
    const isNarrow = useCallback(() => window.innerWidth < breakpoint, [breakpoint]);
    const onServer = useCallback(() => sentToPhone && breakpoint >= PHONE_WIDTH, [sentToPhone, breakpoint]);
    return useSyncExternalStore(onResize, isNarrow, onServer);
}
