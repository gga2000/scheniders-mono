"use client";

// How the mirror turns. Its fork stands on a pole, so mirror and fork go round
// together the way a hand sends them: a finger that goes sideways takes the
// near side along, a push on one half sends that half back. Edge on, nobody can
// see what is in the glass; there the next photo takes the place of the last,
// and the mirror comes round with it, goes a little too far and settles.
//
// The angle counts towards the next photo, on whichever side that lies; only
// `draw` knows the side. It is written straight to the transforms, so the turn
// itself never renders anything. A finger that goes up or down on it scrolls
// the page (`touch-action:pan-y`).

import { useCallback, useEffect, useRef, type RefObject } from "react";
import { flushSync } from "react-dom";

/** Degrees at which the mirror is seen edge on. */
const EDGE = 90;
/** How fast it is thrown over, and how softly it is pushed to show that it
 *  swings (degrees a second). */
const THROWN = 640;
/** How much of that is lost on the way to the edge and won back behind it: a
 *  turn at one pace would show the edge for less than one frame. */
const SLOWS = 0.62;
const NUDGED = 150;
/** The spring that brings it to rest: past straight once, and a hair back. */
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
  /** What turns: the frame with the glass in it, on its fork. */
  disc: RefObject<HTMLElement | null>;
  /** How thick it is: all there is to see of it edge on. */
  rim: RefObject<HTMLElement | null>;
  /** The light that runs over the glass as it turns. */
  glint: RefObject<HTMLElement | null>;
  /** Its shadow on the wall. */
  shadow: RefObject<HTMLElement | null>;
}

/** Hands back a way to throw the mirror over: `then` runs while it is edge on.
 *  `onStep` hears a tap or a pull: the next photo, or the one before. */
export function useSwing({ mirror, disc, rim, glint, shadow }: SwingParts, onStep: (step: Way) => void): (way: Way, then: () => void) => void {
  const throwOver = useRef<(way: Way, then: () => void) => void>((_, then) => then());

  useEffect(() => {
    const m = mirror.current;
    const d = disc.current;
    const r = rim.current;
    const g = glint.current;
    const s = shadow.current;
    if (!m || !d || !r || !g || !s) return;

    const calm = window.matchMedia("(prefers-reduced-motion: reduce)");
    // The next photo waits on the side a page is read towards: there it comes
    // with a finger that goes right, else with one that goes left.
    const forward = getComputedStyle(m).direction === "rtl" ? 1 : -1;
    let angle = 0;
    let speed = 0;
    let lean = 0;
    let going: { way: Way; pace: number; then: () => void } | null = null;
    let frame = 0;
    let last = 0;

    const draw = () => {
      const turn = angle * forward;
      const at = (turn * Math.PI) / 180;
      d.style.transform = `rotateY(${turn}deg)`;
      r.style.transform = `scaleX(${Math.abs(Math.sin(at))})`;
      g.style.transform = `translateX(${(turn / EDGE) * 62}%)`;
      g.style.opacity = String(Math.min(Math.abs(turn) / 34, 1));
      s.style.transform = `scaleX(${Math.max(Math.abs(Math.cos(at)), 0.03)})`;
    };
    const step = (now: number) => {
      const dt = Math.min((now - last) / 1000, 1 / 30);
      last = now;
      if (going) {
        const near = Math.min(Math.max(angle * going.way, 0) / EDGE, 1);
        speed = going.way * going.pace * (1 - SLOWS * near ** 3);
        angle += speed * dt;
        if (angle * going.way >= EDGE) {
          // One frame shows it edge on, whatever the screen's pace; the new
          // photo is in the glass before that frame is painted.
          angle = -EDGE * going.way;
          const { then } = going;
          going = null;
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
      going = { way, then, pace: Math.max(Math.abs(speed), THROWN) };
      swing();
    };
    throwOver.current = send;

    /** How far from the middle it is touched, -1 to 1, and which way that turns
     *  it: the touched side goes back. */
    const side = (e: MouseEvent) => {
      const box = m.getBoundingClientRect();
      return ((e.clientX - box.left) / box.width - 0.5) * 2 * forward;
    };
    const half = (e: MouseEvent): Way => (side(e) < 0 ? -1 : 1);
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
        lean = side(e) * LEAN;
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
      const dt = Math.max(e.timeStamp - grip.time, 1) / 1000;
      angle = Math.min(Math.max(grip.from + dx * forward * TURN, -MOST), MOST);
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
  }, [mirror, disc, rim, glint, shadow, onStep]);

  return useCallback((way, then) => throwOver.current(way, then), []);
}
