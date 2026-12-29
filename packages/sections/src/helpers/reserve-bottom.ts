"use client";

// =====================================================================
// useReserveBottom — room at the end of the page for a bottom bar
// =====================================================================
// A bar fixed to the bottom of the screen (the cart bar, a sticky add to
// cart) floats over whatever is under it, and at the end of the page that
// is the footer's last line. While the bar is up, the page grows by the
// bar's own height, measured, so that line scrolls clear of it. Bars that
// share a page (one of them hidden) get the room of the highest. The
// store's own box grows, not the document's: the document has no ground of
// its own, and the room showed as a white strip under a coloured page.
// =====================================================================

import { useEffect, type RefObject } from "react";

interface Page {
  /** What the page had at its end before the first of its bars. */
  own: string;
  /** The bars on it, and how high each stands. */
  heights: Map<HTMLElement, number>;
}

const pages = new Map<HTMLElement, Page>();

function reserve(box: HTMLElement, page: Page): void {
  box.style.paddingBottom = page.heights.size > 0 ? `${Math.max(...page.heights.values())}px` : page.own;
}

export function useReserveBottom(bar: RefObject<HTMLElement | null>, active: boolean): void {
  useEffect(() => {
    const el = bar.current;
    if (!active || !el) return;
    const box = el.closest<HTMLElement>("[data-store-root]") ?? document.body;
    const page: Page = pages.get(box) ?? { own: box.style.paddingBottom, heights: new Map() };
    pages.set(box, page);
    const measure = () => {
      page.heights.set(el, el.offsetHeight);
      reserve(box, page);
    };
    measure();
    // A bar that changes height (its words wrap, it is hidden) re-measures;
    // where the browser has no ResizeObserver, the first measure stands.
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(measure);
    observer?.observe(el);
    return () => {
      observer?.disconnect();
      page.heights.delete(el);
      if (page.heights.size === 0) pages.delete(box);
      reserve(box, page);
    };
  }, [bar, active]);
}
