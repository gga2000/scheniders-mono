"use client";

import { useCallback, useRef } from "react";
import { useWindowVirtualizer } from "@tanstack/react-virtual";
import { useDocumentOffsetTop } from "@/hooks/use-document-offset-top";

interface WindowRowsOptions {
    /** Rows in the list (for a grid: rows of cards, not cards). */
    count: number;
    /** A row's height before it has been measured, px. */
    estimate: number;
    /** Space between rows, px. */
    gap?: number;
    /** Up to this many rows are all kept on the page, as a plain list. */
    keepAll: number;
}

export interface WindowRows {
    /** On the element that holds the rows. */
    listRef: (element: HTMLElement | null) => void;
    /** On every row, together with `data-index`. */
    rowRef: (element: HTMLElement | null) => void;
    /** False while the list is short enough to show whole. */
    windowed: boolean;
    /** First row to render. */
    start: number;
    /** One past the last row to render. */
    end: number;
    /** Height that stands in for the rows left out above and below, px; 0 for none. */
    before: number;
    after: number;
}

const OVERSCAN = 8;

/**
 * Keeps only the rows near the screen on the page, for a list that grows by
 * «Load more» and scrolls with the window. Rows stay in the normal flow
 * between two spacers, so the list keeps its own markup (flex, grid or table)
 * and its look. Every row left on the page held about 0.2 MB: 1,600 customers
 * took 400 MB.
 */
export function useWindowRows({ count, estimate, gap = 0, keepAll }: WindowRowsOptions): WindowRows {
    const { top, ref: listRef } = useDocumentOffsetTop<HTMLElement>();
    const windowed = count > keepAll;
    // eslint-disable-next-line react-hooks/incompatible-library -- same virtualizer as the orders and products lists
    const virtualizer = useWindowVirtualizer({
        count,
        estimateSize: useCallback(() => estimate, [estimate]),
        gap,
        overscan: OVERSCAN,
        scrollMargin: top,
    });
    const virtualizerRef = useRef(virtualizer);
    const rowRef = useCallback((element: HTMLElement | null) => virtualizerRef.current.measureElement(element), []);

    if (!windowed) return { listRef, rowRef, windowed, start: 0, end: count, before: 0, after: 0 };

    const items = virtualizer.getVirtualItems();
    const first = items[0];
    const last = items[items.length - 1];
    const total = virtualizer.getTotalSize();
    // Before the window has been measured there is no range yet: hold the
    // full height, so a scroll position being restored is not cut short.
    if (!first || !last) return { listRef, rowRef, windowed, start: 0, end: 0, before: 0, after: total };
    return {
        listRef,
        rowRef,
        windowed,
        start: first.index,
        end: last.index + 1,
        // The container's own gap already follows and precedes the spacers.
        before: first.index === 0 ? 0 : first.start - top - gap,
        after: last.index === count - 1 ? 0 : total - (last.end - top) - gap,
    };
}
