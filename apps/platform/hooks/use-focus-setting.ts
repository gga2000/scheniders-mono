"use client";

import { useEffect, type RefObject } from "react";
import type { SettingsSectionId } from "@/lib/settings-sections";

/** How long a section may take to draw the block a link points at before we stop waiting. */
const FOCUS_WAIT_MS = 6000;

/** The element that scrolls: the section itself, or under 1280 the box that also holds the list. */
export function scrollPane(section: HTMLElement): HTMLElement {
    const own = getComputedStyle(section).overflowY === "auto";
    return own ? section : section.parentElement ?? section;
}

/**
 * Scrolls to the `data-setting` block a search result or link names and lights
 * it up for a moment. Sections load their data first, so it waits for the
 * block to appear.
 */
export function useFocusSetting(container: RefObject<HTMLElement | null>, section: SettingsSectionId, focus: string | null) {
    useEffect(() => {
        const root = container.current;
        if (!root || !focus) return;
        const selector = `[data-setting="${CSS.escape(focus)}"]`;
        const light = (el: HTMLElement) => {
            // Scroll only the settings pane (scrollIntoView would also move the page around it).
            const pane = scrollPane(root);
            if (getComputedStyle(pane).overflowY === "auto") {
                const top = el.getBoundingClientRect().top - pane.getBoundingClientRect().top + pane.scrollTop - 24;
                pane.scrollTo({ top: Math.max(0, top), behavior: "smooth" });
            } else {
                // A phone has no pane: the page itself scrolls, under its top bar.
                window.scrollTo({ top: Math.max(0, el.getBoundingClientRect().top + window.scrollY - 80), behavior: "smooth" });
            }
            el.animate(
                [
                    { boxShadow: "0 0 0 3px rgb(251 227 142 / 1)", backgroundColor: "rgb(255 251 235 / 1)" },
                    { boxShadow: "0 0 0 3px rgb(251 227 142 / 0)", backgroundColor: "rgb(255 251 235 / 0)" },
                ],
                { duration: 2400, easing: "ease-out" },
            );
        };
        const found = root.querySelector<HTMLElement>(selector);
        if (found) {
            light(found);
            return;
        }
        const observer = new MutationObserver(() => {
            const el = root.querySelector<HTMLElement>(selector);
            if (!el) return;
            observer.disconnect();
            light(el);
        });
        observer.observe(root, { childList: true, subtree: true });
        const timer = window.setTimeout(() => observer.disconnect(), FOCUS_WAIT_MS);
        return () => {
            observer.disconnect();
            window.clearTimeout(timer);
        };
    }, [container, section, focus]);
}
