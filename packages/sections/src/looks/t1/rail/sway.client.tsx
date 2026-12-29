"use client";

// The photos of a product swing on their hooks as she swipes along the rail:
// what hangs trails behind the hand and settles after it. The one angle is
// written on the row (`--sway`); its stylesheet turns each hanger by it.

import { useEffect, type RefObject } from "react";

/** A swing a second or so long, that dies out after two. */
const STIFF = 46;
const DRAG = 3.4;
/** Pixels a second turn a hanger so many degrees a second, a second. */
const PUSH = 0.16;
const FURTHEST = 9;

export function Sway({ track }: { track: RefObject<HTMLElement | null> }) {
  useEffect(() => {
    const row = track.current;
    if (!row) return;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)");
    const stop = new AbortController();
    let x = row.scrollLeft;
    let angle = 0;
    let turning = 0;
    let frame = 0;
    let last = 0;

    const step = (now: number) => {
      const time = Math.min(0.034, Math.max(0.004, (now - last) / 1000));
      last = now;
      const moved = row.scrollLeft - x;
      x = row.scrollLeft;
      turning += (-STIFF * angle - DRAG * turning - (moved / time) * PUSH) * time;
      angle = Math.min(FURTHEST, Math.max(-FURTHEST, angle + turning * time));
      const still = moved === 0 && Math.abs(angle) < 0.04 && Math.abs(turning) < 0.4;
      row.style.setProperty("--sway", still ? "0deg" : `${angle.toFixed(2)}deg`);
      frame = still ? 0 : requestAnimationFrame(step);
    };
    row.addEventListener(
      "scroll",
      () => {
        if (frame || calm.matches) return;
        last = performance.now();
        frame = requestAnimationFrame(step);
      },
      { passive: true, signal: stop.signal },
    );
    return () => {
      stop.abort();
      cancelAnimationFrame(frame);
    };
  }, [track]);
  return null;
}
