import { useLayoutEffect, useRef } from "react";

/** All the words; «مسح» as its picture; the ways to fill the order as pictures too; or a second line. */
const STEPS = ["words", "tight", "icons", "lines"] as const;

/**
 * Keeps the New order header's buttons off each other: `data-room` on the
 * header says how many keep their words (fill-button-look.ts reads it). It is
 * measured, not guessed from the window's width, because what stands there
 * changes: the drafts and baskets lists come and go, a voice order shows its
 * length, and English words are wider than Arabic ones.
 */
export function useRoomForWords() {
    const header = useRef<HTMLElement>(null);
    const strip = useRef<HTMLDivElement>(null);
    useLayoutEffect(() => {
        const head = header.current, line = strip.current;
        if (!head || !line) return;
        const fit = () => {
            for (const step of STEPS) {
                head.dataset.room = step;
                if (line.scrollWidth <= line.clientWidth) return;
            }
        };
        fit();
        const size = new ResizeObserver(fit);
        size.observe(head);
        const content = new MutationObserver(fit);
        content.observe(line, { childList: true, subtree: true, characterData: true });
        return () => {
            size.disconnect();
            content.disconnect();
        };
    }, []);
    return { header, strip };
}
