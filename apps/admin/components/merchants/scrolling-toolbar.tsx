"use client";

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";

/** How far from the top a bar over the list sits: `top-2`. */
const BAR_TOP_PX = 8;
/** Once the list starts higher than this, the thin bar (56 px high) covers what is left of the full one. */
const SWITCH_AT_PX = 64;

/** The page's own ground behind the top of a bar over the list, so no sliver of a card shows above it. */
const GROUND =
  "isolate before:absolute before:-inset-x-1 before:-top-2 before:-z-10 before:h-10 before:bg-background";

/** Tells whether `mark` is above the line `linePx` from the top of the screen, at once and at every crossing. */
function watchAbove(mark: Element, linePx: number, onChange: (above: boolean) => void): () => void {
  // Everything under the line counts as in view, however far down: a jump
  // over the whole list still reports the crossing.
  const observer = new IntersectionObserver((entries) => onChange(entries.at(-1)?.isIntersecting === false), {
    rootMargin: `-${linePx}px 0px 1000000px 0px`,
  });
  observer.observe(mark);
  return () => observer.disconnect();
}

/**
 * The Merchants toolbar while the list scrolls (Ali's board, d11). At the top
 * the full bar is as it always was and scrolls away with the page; once it is
 * gone the thin bar takes the top of the screen, and "Full toolbar" brings
 * the whole one back there. Scrolled up, the full one is in its place again.
 *
 * The thin bar takes no room in the page and the full one keeps the height of
 * its place wherever it is drawn: nothing moves when they change, so the
 * switching point cannot flicker.
 */
export function ScrollingToolbar({
  full,
  thin,
  listKey,
}: {
  /** `onThin` is given while the bar is over the list: folding it brings the thin bar back. */
  full: (onThin: (() => void) | undefined) => ReactNode;
  thin: (onFull: () => void) => ReactNode;
  /** The search and filters as one string: when it changes the list is a new one, shown from its start. */
  listKey: string;
}) {
  const barStartRef = useRef<HTMLDivElement>(null);
  const fullRef = useRef<HTMLDivElement>(null);
  const listStartRef = useRef<HTMLDivElement>(null);
  const thinRef = useRef<HTMLDivElement>(null);
  /** The caret of the search box a change is about to take away, for the other bar's box. */
  const caretRef = useRef<{ from: number; to: number } | null>(null);

  const [scrolled, setScrolled] = useState(false);
  /** Set while the full bar is over the list: the height its place in the page keeps. */
  const [placeHeight, setPlaceHeight] = useState<number | null>(null);
  const pinned = placeHeight !== null;
  const thinShown = scrolled && !pinned;

  // A new list asked for while scrolled: where the page then has to go.
  const [seenKey, setSeenKey] = useState(listKey);
  const [jump, setJump] = useState<{ to: "bar" | "list" } | null>(null);
  if (seenKey !== listKey) {
    setSeenKey(listKey);
    if (scrolled) setJump({ to: pinned ? "bar" : "list" });
  }

  useEffect(() => {
    const barStart = barStartRef.current;
    const listStart = listStartRef.current;
    if (!barStart || !listStart || typeof IntersectionObserver === "undefined") return;

    const keepCaret = () => {
      const box = document.activeElement;
      const ours = fullRef.current?.contains(box) || thinRef.current?.contains(box);
      caretRef.current =
        ours && box instanceof HTMLInputElement
          ? { from: box.selectionStart ?? box.value.length, to: box.selectionEnd ?? box.value.length }
          : null;
    };
    const stopList = watchAbove(listStart, SWITCH_AT_PX, (above) => {
      keepCaret();
      setScrolled(above);
      if (!above) setJump(null);
    });
    // One pixel early, so a bar exactly at its line counts as back in its place.
    const stopBar = watchAbove(barStart, BAR_TOP_PX - 1, (above) => {
      if (!above) setPlaceHeight(null);
    });
    return () => {
      stopList();
      stopBar();
    };
  }, []);

  // A person typing in one bar's search goes on typing in the other's.
  useLayoutEffect(() => {
    const caret = caretRef.current;
    caretRef.current = null;
    if (!caret) return;
    const box = (thinShown ? thinRef : fullRef).current?.querySelector<HTMLInputElement>('input[type="text"]');
    if (!box || box === document.activeElement) return;
    box.focus({ preventScroll: true });
    box.setSelectionRange(caret.from, caret.to);
  }, [thinShown]);

  // A new list starts at its first shop, right under the bar that asked for it.
  useLayoutEffect(() => {
    if (!jump) return;
    const mark = jump.to === "bar" ? barStartRef.current : listStartRef.current;
    const line = jump.to === "bar" ? BAR_TOP_PX : SWITCH_AT_PX - 1;
    if (mark) window.scrollBy({ top: mark.getBoundingClientRect().top - line, behavior: "instant" });
  }, [jump]);

  return (
    <>
      <div ref={barStartRef} aria-hidden className="mb-0 h-0" />

      <div ref={thinRef} className="sticky top-2 z-30 mb-0 h-0">
        {thinShown && (
          <div className={cn("relative motion-safe:animate-in motion-safe:fade-in motion-safe:duration-150", GROUND)}>
            {thin(() => setPlaceHeight(fullRef.current?.offsetHeight ?? 0))}
          </div>
        )}
      </div>

      <div
        ref={fullRef}
        className={cn("mb-0", pinned && ["sticky top-2 z-30", scrolled && GROUND])}
        style={pinned ? { height: placeHeight } : undefined}
        // Scrolled out of sight, its buttons are out of reach too.
        inert={thinShown}
      >
        {full(pinned ? () => setPlaceHeight(null) : undefined)}
      </div>

      {/* The page's gap comes after this mark, so a new list stands that far under the bar. */}
      <div ref={listStartRef} aria-hidden className="relative h-0">
        {/* A short new list keeps the page long enough to stay where it starts, so the bar being typed in stays too. */}
        {jump && <div className="pointer-events-none absolute left-0 top-0 h-dvh w-px" />}
      </div>
    </>
  );
}
