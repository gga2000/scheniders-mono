"use client";

// The number on his back goes by under a finger that pulls it sideways, and the
// nearest one stays; a tap brings the next. The first time he comes into view
// the numbers roll to his own, so that a shopper sees they can. Where a number
// stands is `--at` in the stylesheet; a pull only adds `--pull` to it. A finger
// that goes up or down scrolls the page (`touch-action`).

import { useEffect, useRef, type RefObject } from "react";
import { motionSpeed } from "../../../helpers/motion-speed";

/** Finger travel that is still a tap (px). */
const TAP = 6;
/** A number let go of is read this far ahead (seconds of its speed). */
const THROW = 0.13;
/** The most numbers one pull goes by. */
const REACH = 3;
/** How much of a pull is left past the first and the last number. */
const END = 0.3;
/** The roll when he is first seen: from this many numbers away, in this long. */
const ROLL = 3;
const ROLL_MS = 1100;

interface Turn {
  at: number;
  of: number;
  rtl: boolean;
}

export function useTurn(back: RefObject<HTMLElement | null>, { at, of, rtl }: Turn, onTurn: (to: number) => void) {
  const now = useRef({ at, onTurn });
  useEffect(() => {
    now.current = { at, onTurn };
  });

  useEffect(() => {
    const box = back.current;
    const strip = box?.querySelector<HTMLElement>("[data-strip]");
    if (!box || !strip) return;
    const ends = new AbortController();
    const { signal } = ends;
    // The next number comes from the side the shop is read toward.
    const side = rtl ? 1 : -1;
    let pull: { id: number; from: number; x: number; time: number; speed: number } | null = null;
    let touched = false;

    const letGo = () => {
      pull = null;
      strip.style.removeProperty("--pull");
      delete strip.dataset.held;
    };

    box.addEventListener(
      "pointerdown",
      (e) => {
        if (pull || e.button !== 0) return;
        touched = true;
        strip.getAnimations().forEach((a) => a.cancel());
        pull = { id: e.pointerId, from: e.clientX, x: e.clientX, time: e.timeStamp, speed: 0 };
      },
      { signal },
    );
    box.addEventListener(
      "pointermove",
      (e) => {
        if (pull?.id !== e.pointerId) return;
        const by = e.clientX - pull.from;
        if (strip.dataset.held === undefined) {
          if (Math.abs(by) < TAP) return;
          strip.dataset.held = "";
          box.setPointerCapture(e.pointerId);
        }
        const time = Math.max(1, e.timeStamp - pull.time);
        pull.speed = 0.6 * ((e.clientX - pull.x) / time) + 0.4 * pull.speed;
        Object.assign(pull, { x: e.clientX, time: e.timeStamp });
        const to = now.current.at + (by * side) / box.clientWidth;
        strip.style.setProperty("--pull", `${(by * (to < 0 || to > of - 1 ? END : 1)).toFixed(1)}px`);
      },
      { signal },
    );
    box.addEventListener(
      "pointerup",
      (e) => {
        if (pull?.id !== e.pointerId) return;
        const { from, speed } = pull;
        const held = strip.dataset.held !== undefined;
        const by = Math.round(((e.clientX - from + speed * THROW * 1000) * side) / box.clientWidth);
        letGo();
        const { at: here, onTurn: turn } = now.current;
        const to = held ? Math.min(of - 1, Math.max(0, here + Math.min(REACH, Math.max(-REACH, by)))) : (here + 1) % of;
        if (to !== here) turn(to);
      },
      { signal },
    );
    box.addEventListener("pointercancel", (e) => pull?.id === e.pointerId && letGo(), { signal });

    const seen = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        seen.disconnect();
        const slower = motionSpeed();
        const { at: here } = now.current;
        const roll = Math.min(ROLL, Math.max(here, of - 1 - here));
        if (touched || slower === 0 || roll === 0) return;
        const from = here - roll >= 0 ? here - roll : here + roll;
        const place = (n: number) => ({ translate: `${n * side * box.clientWidth}px` });
        strip.animate([place(from), place(here)], { duration: ROLL_MS * slower, easing: "cubic-bezier(.2,.8,.2,1)" });
      },
      { threshold: 0.6 },
    );
    seen.observe(box);

    return () => {
      ends.abort();
      seen.disconnect();
      letGo();
    };
  }, [back, of, rtl]);
}
