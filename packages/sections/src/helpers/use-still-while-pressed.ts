"use client";

import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";

/** Held longer than this it is not a tap. Also ends a press whose end never
 *  reaches the page: a computer's own list swallows it. */
const LONGEST_TAP_MS = 1_000;

/**
 * What a part shows, kept as it is while the shopper presses somewhere else on
 * the page. A tap first takes the focus out of the box being written in, and
 * a box that grows at that moment pushes the button away from under the finger:
 * the browser then gives the click to whatever stands there instead.
 *
 * `part` is the part itself: a press inside it moves nothing away.
 */
export function useStillWhilePressed<T>(now: T, part: RefObject<HTMLElement | null>): T {
  const [held, setHeld] = useState<{ value: T } | null>(null);
  const latest = useRef(now);
  // With the drawing itself, not after it: a press right after the part changed
  // would otherwise hold what stood there before, and move the button itself.
  useLayoutEffect(() => {
    latest.current = now;
  }, [now]);

  useEffect(() => {
    let timer: number | undefined;
    const letGo = () => {
      window.clearTimeout(timer);
      setHeld(null);
    };
    const hold = (e: Event) => {
      if (e.target instanceof Node && part.current?.contains(e.target)) return;
      window.clearTimeout(timer);
      timer = window.setTimeout(letGo, LONGEST_TAP_MS);
      setHeld((already) => already ?? { value: latest.current });
    };
    // The click, when there is one, comes in the same moment as the mouse's
    // release. A finger's release comes before its mousedown and click.
    const released = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(letGo, 0);
    };
    const listeners = [
      ["pointerdown", hold],
      ["mousedown", hold],
      ["mouseup", released],
      ["pointercancel", released],
      // Its target is settled by now, and what the click does may need the part as it is.
      ["click", letGo],
    ] as const;
    for (const [type, listener] of listeners) window.addEventListener(type, listener, true);
    return () => {
      window.clearTimeout(timer);
      for (const [type, listener] of listeners) window.removeEventListener(type, listener, true);
    };
  }, [part]);

  return held ? held.value : now;
}
