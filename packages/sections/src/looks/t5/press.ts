"use client";

import { useEffect, useRef, useSyncExternalStore, type RefObject } from "react";

const STILL = "(prefers-reduced-motion: reduce)";

function watchStill(onChange: () => void) {
  const media = window.matchMedia(STILL);
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
}

/** True when the visitor asked their device for less movement. */
export function useStill(): boolean {
  return useSyncExternalStore(
    watchStill,
    () => window.matchMedia(STILL).matches,
    () => false,
  );
}

/** A short buzz on phones that have one. Silent everywhere else. */
export function buzz(pattern: number | number[]): void {
  if ("vibrate" in navigator) navigator.vibrate(pattern);
}

/**
 * Runs `frame` on every screen refresh while the section around `ref` is on
 * screen (the section, because the moving piece itself may leave the screen).
 * `frame` gets the milliseconds since the last refresh (at most 50, so a tab
 * that slept does not jump) and returns false when it has nothing left to
 * move; `wake` starts it again.
 */
export function useFrames(
  ref: RefObject<Element | null>,
  frame: (elapsed: number, now: number) => boolean,
): RefObject<() => void> {
  const latest = useRef(frame);
  const wake = useRef<() => void>(() => {});

  useEffect(() => {
    latest.current = frame;
  });

  useEffect(() => {
    const element = ref.current?.closest("section") ?? ref.current;
    if (!element) return;
    let id = 0;
    let last = 0;
    let seen = false;

    const step = (now: number) => {
      const elapsed = last === 0 ? 16 : Math.min(50, now - last);
      last = now;
      id = latest.current(elapsed, now) && seen ? requestAnimationFrame(step) : 0;
      if (id === 0) last = 0;
    };
    const start = () => {
      if (id === 0 && seen) id = requestAnimationFrame(step);
    };
    wake.current = start;

    const watcher = new IntersectionObserver(([entry]) => {
      seen = entry?.isIntersecting ?? false;
      if (seen) start();
    });
    watcher.observe(element);
    return () => {
      watcher.disconnect();
      cancelAnimationFrame(id);
      wake.current = () => {};
    };
  }, [ref]);

  return wake;
}

/** 0 to 1, slow at both ends. */
export function ease(t: number): number {
  const k = Math.min(1, Math.max(0, t));
  return k * k * (3 - 2 * k);
}

export function clamp(value: number, low: number, high: number): number {
  return Math.min(high, Math.max(low, value));
}
