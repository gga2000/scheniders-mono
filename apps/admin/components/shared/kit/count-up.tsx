"use client";

import { useEffect, useRef, useState } from "react";
import { useReducedMotion } from "./reduced-motion";

/** How long the one count takes, in ms: long enough to see, short enough not to wait for. */
const DURATION_MS = 700;

const easeOut = (t: number) => 1 - (1 - t) ** 3;

/**
 * A number that counts up once, from 0, the first time it is drawn; later
 * changes show at once, so a number that refreshes every minute never
 * flickers. With less motion asked for, it is the number from the start.
 */
export function CountUp({ value, format }: { value: number; format: (n: number) => string }) {
  const reduce = useReducedMotion();
  const counted = useRef(false);
  const [shown, setShown] = useState(value);

  useEffect(() => {
    if (reduce || counted.current) {
      setShown(value);
      return;
    }
    counted.current = true;
    let frame = 0;
    const start = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / DURATION_MS);
      setShown(value * easeOut(t));
      if (t < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [value, reduce]);

  return <span className="tabular-nums">{format(Number.isInteger(value) ? Math.round(shown) : shown)}</span>;
}
