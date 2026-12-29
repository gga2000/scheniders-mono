"use client";

// The hand on the magnifying glass. Where it lies and how it comes in is the
// stylesheet's; once it is held or sent to a piece, its place is written here
// straight to the transforms (the glass, and the enlarged scene inside it that
// runs the other way), so moving it never renders anything again.
//
// In the hand it shows exactly what is under it. Laid down on a piece near an
// edge it leans back into the scene, so the glass and the piece in it are
// always seen whole. Its handle points at the hand that holds it, which stays
// off to the lower left (lower right in a page read from the left).
//
// A finger that goes up or down on it scrolls the page (`touch-action:pan-y`);
// one that starts sideways holds it and then moves it freely.

import { useCallback, useEffect, useRef } from "react";
import { apart, between, inside, leaning, middleOf, pull, rests, still, TAP, type Drawn, type Point } from "./lens-motion";

export const ZOOM = 1.75;

/** The way (px) over which a glass that leaned stands straight in the hand. */
const STRAIGHTEN = 60;
/** Untouched, it goes over to the next piece once and comes back (ms). */
const SHOW_AFTER = 3600;
const SHOW_FOR = 2300;

export interface LensParts {
  scene: Drawn;
  /** Drawn by the stylesheet, seen by nobody: where the middle of the glass may come to rest. */
  room: Drawn;
  lens: Drawn;
  copy: Drawn;
}

/** Hands back a way to send the glass to a piece; `onPiece` hears which one it is at. */
export function useLens({ scene, room, lens, copy }: LensParts, onPiece: (index: number) => void): (index: number) => void {
  const send = useRef<(index: number) => void>(() => {});

  useEffect(() => {
    const s = scene.current;
    const r = room.current;
    const l = lens.current;
    const c = copy.current;
    if (!s || !r || !l || !c) return;

    const calm = window.matchMedia("(prefers-reduced-motion: reduce)");
    const places = [...s.querySelectorAll<HTMLElement>("a[data-place]")];
    const middle = (i: number) => middleOf(places[i]);
    const rest = (i: number) => inside(middle(i), r);
    const turning = [...l.querySelectorAll<HTMLElement>("[data-turns]")];
    const side = getComputedStyle(s).direction === "rtl" ? -1 : 1;
    const lean = () => leaning(at, middle(0), turning[0], side);

    /** The glass, and the point of the scene seen in its middle. */
    const at = still();
    const eye = still();
    let turn = 0;
    let current = 0;
    // Until it is first moved, the stylesheet has it.
    let moved = false;
    let frame = 0;
    let last = 0;

    const draw = () => {
      l.style.transform = `translate3d(${at.x}px,${at.y}px,0)`;
      c.style.transform = `scale(${ZOOM}) translate3d(${-eye.x}px,${-eye.y}px,0)`;
      for (const part of turning) part.style.rotate = `${turn}deg`;
    };
    /** Into the hand, from where it is drawn now: also while still coming in. */
    const take = () => {
      cancelAnimationFrame(frame);
      l.dataset.glass = "held";
      if (moved) return;
      const box = s.getBoundingClientRect();
      const now = l.getBoundingClientRect();
      at.x = eye.x = now.left - box.left;
      at.y = eye.y = now.top - box.top;
      moved = true;
      l.style.animation = c.style.animation = "none";
      draw();
    };
    const down = () => {
      Object.assign(at, still(), rest(current));
      Object.assign(eye, still(), middle(current));
      turn = lean();
      l.dataset.glass = "laid";
      draw();
    };
    const step = (now: number) => {
      const dt = Math.min((now - last) / 1000, 1 / 30);
      last = now;
      pull(at, rest(current), dt);
      pull(eye, middle(current), dt);
      if (rests(at, rest(current)) && rests(eye, middle(current))) return down();
      turn += (lean() - turn) * 0.2;
      if (apart(at, rest(current)) < 12) l.dataset.glass = "laid";
      draw();
      frame = requestAnimationFrame(step);
    };
    /** Lay it on the piece it is at. */
    const lay = () => {
      if (calm.matches) return down();
      last = performance.now();
      frame = requestAnimationFrame(step);
    };
    const over = (i: number) => {
      if (i === current) return;
      current = i;
      onPiece(i);
    };
    const go = (i: number) => {
      take();
      over(i);
      lay();
    };

    // Nobody has touched the page yet: it shows once that it moves. It never
    // changes the piece once a hand is on its way to something.
    let show = 0;
    const quiet = () => window.clearTimeout(show);
    if (places.length > 1 && !calm.matches) {
      show = window.setTimeout(() => {
        go(1);
        show = window.setTimeout(() => go(0), SHOW_FOR);
      }, SHOW_AFTER);
    }
    send.current = (i) => {
      quiet();
      go(i);
    };

    const point = (e: PointerEvent): Point => {
      const box = s.getBoundingClientRect();
      return { x: e.clientX - box.left, y: e.clientY - box.top };
    };
    const nearest = () => {
      const far = places.map((_, i) => apart(middle(i), eye));
      return far.indexOf(Math.min(...far));
    };
    let grip: { from: Point; dx: number; dy: number; moving: boolean; time: number } | null = null;
    // The click that ends a move opens nothing.
    let carried = false;

    const press = (e: PointerEvent) => {
      carried = false;
      if (e.button !== 0 || !e.isPrimary) return;
      take();
      const p = point(e);
      grip = { from: p, dx: at.x - p.x, dy: at.y - p.y, moving: false, time: e.timeStamp };
    };
    const move = (e: PointerEvent) => {
      if (!grip || !e.isPrimary) return;
      const p = point(e);
      if (!grip.moving) {
        if (apart(p, grip.from) < TAP) return;
        grip.moving = true;
        l.setPointerCapture(e.pointerId);
      }
      const to = { x: between(p.x + grip.dx, 0, s.clientWidth), y: between(p.y + grip.dy, 0, s.clientHeight) };
      const dt = Math.max(e.timeStamp - grip.time, 1) / 1000;
      const leans = Math.exp(-apart(to, at) / STRAIGHTEN);
      grip.time = e.timeStamp;
      Object.assign(eye, { x: to.x + (eye.x - at.x) * leans, y: to.y + (eye.y - at.y) * leans });
      Object.assign(at, to, { vx: (to.x - at.x) / dt, vy: (to.y - at.y) / dt });
      turn += (lean() - turn) * 0.35;
      draw();
      over(nearest());
    };
    const release = () => {
      if (!grip) return;
      carried = grip.moving;
      grip = null;
      // It is laid down, not thrown.
      const slow = { vx: at.vx * 0.2, vy: at.vy * 0.2 };
      Object.assign(at, slow);
      Object.assign(eye, slow);
      lay();
    };
    const click = (e: MouseEvent) => {
      if (!carried) return;
      carried = false;
      e.preventDefault();
      e.stopPropagation();
    };

    // A new width moves the pieces; the glass goes with its own.
    const resize = new ResizeObserver(() => {
      if (!moved || grip) return;
      cancelAnimationFrame(frame);
      down();
    });
    resize.observe(s);

    const stop = new AbortController();
    const { signal } = stop;
    l.addEventListener("pointerdown", press, { signal });
    l.addEventListener("pointermove", move, { signal });
    window.addEventListener("pointerup", release, { signal });
    window.addEventListener("pointercancel", release, { signal });
    l.addEventListener("click", click, { signal, capture: true });
    l.addEventListener("dragstart", (e) => e.preventDefault(), { signal });

    const passing = (e: PointerEvent) => {
      if (e.target instanceof Element && e.target.closest("a,button")) quiet();
    };
    for (const touch of ["pointerdown", "wheel", "scroll", "keydown"]) window.addEventListener(touch, quiet, { signal, passive: true });
    window.addEventListener("pointerover", passing, { signal, passive: true });

    return () => {
      quiet();
      cancelAnimationFrame(frame);
      resize.disconnect();
      stop.abort();
    };
  }, [scene, room, lens, copy, onPiece]);

  return useCallback((i: number) => send.current(i), []);
}
