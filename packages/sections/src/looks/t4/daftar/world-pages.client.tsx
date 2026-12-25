"use client";

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";

/** Two facing pages: a world, and what the shop has from it. */
export interface Spread {
  key: string;
  world: ReactNode;
  goods: ReactNode;
}

/** How much of each page's scrolling the open book lies still. */
const STAY = 0.38;

/** How far leaf `i` has turned, 0 to 1, after `walked` pages of scrolling. */
function turned(walked: number, i: number): number {
  const t = Math.min(1, Math.max(0, (walked - i - STAY) / (1 - STAY)));
  return t * t * (3 - 2 * t);
}

/** The book: scrolling turns its pages. Which way they turn, and where the
 *  spine is, is the stylesheet's; this only says how far. */
export function WorldPagesClient({ spreads }: { spreads: Spread[] }) {
  const stage = useRef<HTMLDivElement | null>(null);
  const [at, setAt] = useState(0);
  const last = spreads.length - 1;

  useEffect(() => {
    const el = stage.current;
    const book = el?.parentElement;
    if (!el || !book || last < 1) return;
    const calm =
      window.matchMedia("(prefers-reduced-motion: reduce)").matches || el.closest('[data-bk-motion="reduce"]') !== null;
    const leaves = [...el.querySelectorAll<HTMLElement>("[data-leaf]")];
    let frame = 0;
    const draw = () => {
      frame = 0;
      const top = Number.parseFloat(getComputedStyle(el).top) || 0;
      const track = book.offsetHeight - el.offsetHeight;
      const walked = track > 0 ? (Math.min(track, Math.max(0, top - book.getBoundingClientRect().top)) / track) * last : 0;
      leaves.forEach((leaf, i) => {
        const raw = turned(walked, i);
        const t = calm ? Math.round(raw) : raw;
        leaf.style.setProperty("--t", t.toFixed(4));
        // A turned leaf lies on the ones turned before it.
        leaf.style.zIndex = String(t < 0.5 ? leaves.length - i : leaves.length + i);
      });
      setAt(leaves.filter((_, i) => turned(walked, i) >= 0.5).length);
    };
    const onScroll = () => {
      frame ||= requestAnimationFrame(draw);
    };
    draw();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, [last]);

  // Pages under other pages cannot be tabbed into.
  return (
    <div ref={stage} className="t4wp-stage">
      <div className="t4wp-half" inert={at !== 0}>
        {spreads[0].world}
      </div>
      {spreads.slice(0, -1).map((spread, i) => (
        <div key={spread.key} data-leaf className="t4wp-leaf" style={{ zIndex: last - i } as CSSProperties}>
          <div className="t4wp-face" inert={at !== i}>
            {spread.goods}
          </div>
          <div className="t4wp-face" inert={at !== i + 1}>
            {spreads[i + 1].world}
          </div>
        </div>
      ))}
      <div className="t4wp-half" inert={at !== last}>
        {spreads[last].goods}
      </div>
    </div>
  );
}
