"use client";

import { useEffect, useRef, type MouseEvent } from "react";
import { useOrderStore } from "@/store/use-order-store";

/** What answers a press by itself. `data-own-press` is for a group of buttons: the gaps between them are a near miss, not the card. */
const OWN_PRESS = "a, button, input, select, textarea, label, summary, [role=button], [role=checkbox], [contenteditable=true], [data-own-press]";

/** A menu or a small window hanging from a button: the next press beside it closes it (a tooltip is none of these). */
const HANGING = "[data-radix-popper-content-wrapper] :is([role=menu], [role=dialog], [role=listbox])";

/** As long as the card's editable texts wait to see whether a second press follows. */
const SECOND_PRESS_MS = 250;

const writesText = (element: Element) => [...element.childNodes].some((node) => node.nodeType === Node.TEXT_NODE && node.textContent?.trim());

/**
 * Opens an order from a press on any part of its card that has no press of its
 * own. A press that only closes a menu or ends an edit opens nothing, and
 * selecting a text to copy it still works: the end of a selection opens
 * nothing, and a press on a text waits for the second one that selects the word.
 */
export function useCardPress(open: () => void) {
    const waiting = useRef<ReturnType<typeof setTimeout>>(undefined);
    const endsSomething = useRef(false);
    useEffect(() => () => clearTimeout(waiting.current), []);

    return {
        // While the menu is still open: it closes on this same press, before the click.
        onPointerDownCapture: () => {
            endsSomething.current = useOrderStore.getState().editingCell !== null || document.querySelector(HANGING) !== null;
        },
        onClick: (event: MouseEvent<HTMLElement>) => {
            clearTimeout(waiting.current);
            const { target, currentTarget } = event;
            // A menu or a window opened from the card bubbles here through React, from elsewhere on the page.
            if (endsSomething.current || !(target instanceof Element) || !currentTarget.contains(target)) return;
            const own = target.closest(OWN_PRESS);
            if (own && currentTarget.contains(own)) return;
            if (window.getSelection()?.isCollapsed === false) return;
            if (!writesText(target)) open();
            else if (event.detail < 2) waiting.current = setTimeout(open, SECOND_PRESS_MS);
        },
    };
}
