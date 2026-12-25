"use client";

import { useLayoutEffect } from "react";

/** How high each section further down a page was when the shopper left it, by the page's address. */
const heightsOf = new Map<string, Map<string, number>>();

/**
 * Where the shopper lands on a page.
 *
 * A new page opens at its top. Next.js goes there when the topmost box the page draws has scrolled out of sight. A
 * header that stays on screen never does, and <main> draws no box, so a product opened from far down a page started in
 * its middle. The box here lies at the very top and scrolls away with the page.
 *
 * Going back returns to where the shopper left off. The browser goes there before the sections further down are drawn
 * (LazySection), when each is still as high as RenderPage guesses for its kind. They get the heights they had instead.
 */
export function PagePlace() {
  useLayoutEffect(() => {
    const address = location.pathname + location.search;
    const heights = heightsOf.get(address) ?? new Map<string, number>();
    heightsOf.set(address, heights);
    const watch = new ResizeObserver((entries) => {
      for (const { target, contentRect } of entries) {
        // A section taken off the page is reported once more, with no height.
        if (target instanceof HTMLElement && target.isConnected && target.dataset.lazyFor) heights.set(target.dataset.lazyFor, contentRect.height);
      }
    });
    for (const section of document.querySelectorAll<HTMLElement>("[data-lazy-for]")) {
      const height = heights.get(section.dataset.lazyFor ?? "");
      if (height !== undefined) section.style.containIntrinsicSize = `auto ${height}px`;
      watch.observe(section);
    }
    return () => watch.disconnect();
  }, []);

  return <span aria-hidden="true" className="absolute top-0" />;
}
