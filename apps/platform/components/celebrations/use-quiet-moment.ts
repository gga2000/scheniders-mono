"use client";

import { useEffect, useEffectEvent } from "react";

const LOOK_EVERY_MS = 1_000;
/** For a win the person just caused themselves: the answer to a press cannot come seconds later. */
const LOOK_SOON_MS = 200;
const TYPING = "input, textarea, select, [contenteditable='true']";
/** An open window, card or menu, wherever it comes from: they all say what they are. */
const OPEN = "[role='dialog'], [role='alertdialog'], [role='menu'], [role='listbox'], .toast-card";

/** The page is in front of someone, with no window of its own over it. */
export const isPageInFront = (): boolean => document.visibilityState === "visible" && document.querySelector(OPEN) === null;

const isQuiet = (): boolean => isPageInFront() && !document.activeElement?.matches(TYPING);

/** While something waits to be shown: calls back once nobody is typing and nothing is open over the page, two looks in a row. */
export function useQuietMoment(waiting: boolean, soon: boolean, onQuiet: () => void): void {
    const quiet = useEffectEvent(onQuiet);
    useEffect(() => {
        if (!waiting) return;
        let before = false;
        const timer = setInterval(() => {
            const now = isQuiet();
            if (now && before) quiet();
            before = now;
        }, soon ? LOOK_SOON_MS : LOOK_EVERY_MS);
        return () => clearInterval(timer);
    }, [waiting, soon]);
}
