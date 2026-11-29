"use client";

// =====================================================================
// useReserveBottom — room at the end of the page for a bottom bar
// =====================================================================
// A bar fixed to the bottom of the screen (the cart bar, a sticky add to
// cart) floats over whatever is under it, and at the end of the page that
// is the footer's last line. While the bar is up, the page grows by the
// bar's own height, measured, so that line scrolls clear of it.
// =====================================================================

import { useEffect, type RefObject } from "react";

export function useReserveBottom(bar: RefObject<HTMLElement | null>, active: boolean): void {
  useEffect(() => {
    const el = bar.current;
    if (!active || !el) return;
    const body = document.body;
    const previous = body.style.paddingBottom;
    const reserve = () => {
      body.style.paddingBottom = `${el.offsetHeight}px`;
    };
    reserve();
    // A bar that changes height (its words wrap) re-measures; where the
    // browser has no ResizeObserver, the first measure stands.
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(reserve);
    observer?.observe(el);
    return () => {
      observer?.disconnect();
      body.style.paddingBottom = previous;
    };
  }, [bar, active]);
}
