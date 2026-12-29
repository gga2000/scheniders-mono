"use client";

// How the mirror swings. It hangs on a pin at each side, so it turns over its
// level axis: a push on the upper half sends the top back, one on the lower
// half the other way. Edge on, nobody can see what is in the glass; there the
// next photo takes the place of the last, and the mirror comes round with it,
// goes a little too far and settles.
//
// The angle is written straight to the transforms, so the swing itself never
// renders anything. A finger that goes up or down on it scrolls the page
// (`touch-action:pan-y`); one that goes sideways pulls the mirror over.

import { useCallback, useEffect, useRef, type RefObject } from "react";
import { flushSync } from "react-dom";

/** Degrees at which the mirror is seen edge on. */
const EDGE = 90;
/** How fast it is thrown over, and how softly it is pushed to show that it
 *  swings (degrees a second). */
const THROWN = 640;
const NUDGED = 150;
/** The spring that brings it to rest: past upright once, and a hair back. */
const PULL = 84;
const DRAG = 10.5;
/** How far it leans under a pointer, and under a press (degrees). */
const LEAN = 5;
const PRESSED = 10;
/** A finger: how far it may travel and still tap (px), degrees for a px of its
 *  way, the most it turns the mirror by itself, and what sends it over. */
const TAP = 6;
const TURN = 0.4;
const MOST = 72;
const OVER = 22;

export type Way = 1 | -1;

export interface SwingParts {
  /** What is pressed and pulled. */
  mirror: RefObject<HTMLButtonElement | null>;
  /** What turns: the frame with the glass in it. */
  disc: RefObject<HTMLElement | null>;
  /** The light that runs over the glass as it turns. */
  glint: RefObject<HTMLElement | null>;
  /** The mirror's round shadow on the wall. */
  shadow: RefObject<HTMLElement | null>;
}

/** Hands back a way to throw the mirror over: `then` runs while it is edge on.
 *  `onStep` hears a tap or a pull: the next photo, or the one before. */
export function useSwing({ mirror, disc, glint, shadow }: SwingParts, onStep: (step: Way) => void): (way: Way, then: () => void) => void {
  const throwOver = useRef<(way: Way, then: () => void) => void>((_, then) => then());

  useEffect(() => {
    const m = mirror.current;
    const d = disc.current;
    const g = glint.current;
    const s = shadow.current;
    if (!m || !d || !g || !s) return;

    const calm = window.matchMedia("(prefers-reduced-motion: reduce)");
    let angle = 0;
    let speed = 0;
    let lean = 0;
    let going: { way: Way; then: () => void } | null = null;
    let frame = 0;
    let last = 0;

    const draw = () => {
      d.style.transform = `rotateX(${angle}deg)`;
      g.style.transform = `translateY(${(angle / EDGE) * 62}%)`;
      g.style.opacity = String(Math.min(Math.abs(angle) / 34, 1));
      s.style.transform = `scaleY(${Math.max(Math.abs(Math.cos((angle * Math.PI) / 180)), 0.03)})`;
    };
    const step = (now: number) => {
      const dt = Math.min((now - last) / 1000, 1 / 30);
      last = now;
      if (going) {
        speed = going.way * Math.max(Math.abs(speed), THROWN);
        angle += speed * dt;
        if (angle * going.way >= EDGE) {
          angle -= 2 * EDGE * going.way;
          const { then } = going;
          going = null;
          // The new photo is in the glass before this frame is painted.
          flushSync(then);
        }
      } else {
        speed += ((lean - angle) * PULL - speed * DRAG) * dt;
        angle += speed * dt;
      }
      const still = !going && Math.abs(angle - lean) < 0.05 && Math.abs(speed) < 0.5;
      if (still) angle = lean;
      draw();
      frame = still ? 0 : requestAnimationFrame(step);
    };
    const swing = () => {
      if (frame || calm.matches) return;
      last = performance.now();
      frame = requestAnimationFrame(step);
    };
    const send = (way: Way, then: () => void) => {
      if (calm.matches) return then();
      going = { way, then };
      swing();
    };
    throwOver.current = send;

    /** Which half is pressed: the way the top goes. */
    const half = (e: MouseEvent): Way => {
      const box = m.getBoundingClientRect();
      return e.clientY < box.top + box.height / 2 ? 1 : -1;
    };
    let grip: { x: number; y: number; from: number; at: number; time: number; pulled: boolean } | null = null;
    // The click that ends a pull turns nothing over.
    let pulled = false;

    const press = (e: PointerEvent) => {
      pulled = false;
      if (e.button !== 0 || !e.isPrimary) return;
      grip = { x: e.clientX, y: e.clientY, from: angle, at: angle, time: e.timeStamp, pulled: false };
      lean = half(e) * PRESSED;
      swing();
    };
    const move = (e: PointerEvent) => {
      if (!grip) {
        if (e.pointerType !== "mouse") return;
        const box = m.getBoundingClientRect();
        lean = (0.5 - (e.clientY - box.top) / box.height) * 2 * LEAN;
        return swing();
      }
      if (!e.isPrimary || calm.matches) return;
      const dx = e.clientX - grip.x;
      const dy = e.clientY - grip.y;
      if (!grip.pulled) {
        if (Math.hypot(dx, dy) < TAP) return;
        grip.pulled = true;
        m.setPointerCapture(e.pointerId);
        cancelAnimationFrame(frame);
        frame = 0;
        going = null;
      }
      // The next photo waits on the side a page is read towards.
      const forward = getComputedStyle(m).direction === "rtl" ? 1 : -1;
      const way = Math.abs(dx) > Math.abs(dy) ? dx * forward : dy;
      const dt = Math.max(e.timeStamp - grip.time, 1) / 1000;
      angle = Math.min(Math.max(grip.from + way * TURN, -MOST), MOST);
      speed = (angle - grip.at) / dt;
      Object.assign(grip, { at: angle, time: e.timeStamp });
      draw();
    };
    const release = () => {
      if (!grip) return;
      pulled = grip.pulled;
      grip = null;
      lean = 0;
      if (pulled && Math.abs(angle) > OVER) {
        const way: Way = angle > 0 ? 1 : -1;
        send(way, () => onStep(way));
      } else swing();
    };
    const leave = () => {
      if (grip) return;
      lean = 0;
      swing();
    };
    const click = (e: MouseEvent) => {
      if (pulled) {
        pulled = false;
        return;
      }
      // From a keyboard there is no half to press.
      send(e.detail === 0 ? 1 : half(e), () => onStep(1));
    };

    const stop = new AbortController();
    const { signal } = stop;
    m.addEventListener("pointerdown", press, { signal });
    m.addEventListener("pointermove", move, { signal });
    m.addEventListener("pointerleave", leave, { signal });
    window.addEventListener("pointerup", release, { signal });
    window.addEventListener("pointercancel", release, { signal });
    m.addEventListener("click", click, { signal });
    m.addEventListener("dragstart", (e) => e.preventDefault(), { signal });

    // Once, when it comes into sight, it shows that it swings.
    const seen = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        seen.disconnect();
        if (grip || going) return;
        speed = NUDGED;
        swing();
      },
      { threshold: 0.6 },
    );
    seen.observe(m);

    return () => {
      cancelAnimationFrame(frame);
      seen.disconnect();
      stop.abort();
    };
  }, [mirror, disc, glint, shadow, onStep]);

  return useCallback((way, then) => throwOver.current(way, then), []);
}
