"use client";

// =====================================================================
// useReserveBottom — room at the end of the page for a bottom bar
// =====================================================================
// A bar fixed to the bottom of the screen (the cart bar, a sticky add to
// cart) floats over whatever is under it, and at the end of the page that
// is the footer's last line. While the bar is up, the page grows by the
// bar's own height, measured, so that line scrolls clear of it. Bars that
// share a page (one of them hidden) get the room of the highest.
// =====================================================================

import { useEffect, type RefObject } from "react";

/** The bars on the page, and how high each stands. */
const heights = new Map<HTMLElement, number>();
/** What the page had at its end before the first of them. */
let own = "";

const reserve = () => {
  document.body.style.paddingBottom = heights.size > 0 ? `${Math.max(...heights.values())}px` : own;
};

export function useReserveBottom(bar: RefObject<HTMLElement | null>, active: boolean): void {
  useEffect(() => {
    const el = bar.current;
    if (!active || !el) return;
    if (heights.size === 0) own = document.body.style.paddingBottom;
    const measure = () => {
      heights.set(el, el.offsetHeight);
      reserve();
    };
    measure();
    // A bar that changes height (its words wrap, it is hidden) re-measures;
    // where the browser has no ResizeObserver, the first measure stands.
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(measure);
    observer?.observe(el);
    return () => {
      observer?.disconnect();
      heights.delete(el);
      reserve();
    };
  }, [bar, active]);
}
