"use client";

import { useEffect, useRef, useState, type ChangeEvent, type KeyboardEvent } from "react";
import { buzz, clamp } from "./press";

/**
 * A slider with a few stops. It glides under the finger, so what it moves
 * moves with it, and comes to rest on the nearest stop. `at` is where it is
 * now, `stop` the stop it is on, and `input` belongs on an <input>.
 */
export function useStops(count: number, first: number) {
  const last = count - 1;
  const [at, setAt] = useState(first);
  const [held, setHeld] = useState(false);
  const gliding = useRef(0);

  useEffect(() => () => cancelAnimationFrame(gliding.current), []);

  const glideTo = (from: number, stop: number) => {
    cancelAnimationFrame(gliding.current);
    let now = from;
    const step = () => {
      now += (stop - now) * 0.24;
      const there = Math.abs(stop - now) < 0.004;
      setAt(there ? stop : now);
      if (!there) gliding.current = requestAnimationFrame(step);
    };
    gliding.current = requestAnimationFrame(step);
  };
  const hold = () => {
    cancelAnimationFrame(gliding.current);
    setHeld(true);
  };
  const moveTo = (next: number) => {
    if (Math.round(next) !== Math.round(at)) buzz(8);
    setAt(clamp(next, 0, last));
  };
  const settle = () => {
    setHeld(false);
    glideTo(at, Math.round(at));
  };

  return {
    at,
    stop: Math.round(at),
    held,
    input: {
      type: "range",
      dir: "ltr",
      min: 0,
      max: last,
      step: 0.01,
      value: at,
      onPointerDown: hold,
      onPointerUp: settle,
      onPointerCancel: settle,
      onKeyDown: (event: KeyboardEvent) => {
        const way = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[event.key];
        if (!way) return;
        event.preventDefault();
        glideTo(at, clamp(Math.round(at) + way, 0, last));
      },
      onChange: (event: ChangeEvent<HTMLInputElement>) => moveTo(Number(event.target.value)),
    },
    /** For a handle of the scene's own, in the place of the input's. */
    hold,
    moveTo,
    settle,
    goTo: (stop: number) => glideTo(at, stop),
  } as const;
}
