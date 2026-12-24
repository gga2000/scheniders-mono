"use client";

// The loupe's hand: where it is, where it is going, and which piece it is
// over. Position lives in refs and is written as transforms from one
// animation frame loop that stops once the loupe is at rest, so moving it
// never re-renders the tray. Only the loupe takes the finger
// (`touch-action: none` on it alone): a swipe anywhere else scrolls the page.

import { useCallback, useEffect, useRef, type RefObject } from "react";

export const ZOOM = 2.2;

/** How far a pointer may travel and still count as a tap. */
const TAP = 7;
/** A finger covers what it points at, so the loupe rides above it. */
const FINGER_LIFT = 44;

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), Math.max(lo, hi));

function nearest(places: Box[], x: number, y: number): number {
  let best = 0;
  let bestDistance = Infinity;
  places.forEach((p, i) => {
    const d = Math.hypot(x - clamp(x, p.x, p.x + p.w), y - clamp(y, p.y, p.y + p.h));
    if (d < bestDistance) {
      best = i;
      bestDistance = d;
    }
  });
  return best;
}

export function useLoupe({
  on,
  grid,
  lens,
  copy,
  onPiece,
}: {
  on: boolean;
  grid: RefObject<HTMLDivElement | null>;
  lens: RefObject<HTMLDivElement | null>;
  copy: RefObject<HTMLDivElement | null>;
  onPiece: (index: number) => void;
}): (index: number) => void {
  const rest = useRef<(index: number) => void>(() => {});
  const report = useRef(onPiece);
  useEffect(() => {
    report.current = onPiece;
  });

  useEffect(() => {
    const g = grid.current;
    const l = lens.current;
    const c = copy.current;
    if (!on || !g || !l || !c) return;

    const calm = window.matchMedia("(prefers-reduced-motion: reduce)");
    const links = [...g.querySelectorAll<HTMLElement>("[data-place]")];
    let places: Box[] = [];
    let size = { w: 0, h: 0, r: 0 };
    let current = 0;
    const at = { x: 0, y: 0, vx: 0, vy: 0 };
    const to = { x: 0, y: 0 };
    let frame = 0;
    let last = 0;

    const draw = () => {
      l.style.transform = `translate3d(${at.x}px,${at.y}px,0)`;
      c.style.transform = `translate3d(${size.r - at.x * ZOOM}px,${size.r - at.y * ZOOM}px,0)`;
    };
    // A damped spring just under critical: the glass has a little weight and
    // never swings past the piece by more than a hair.
    const step = (now: number) => {
      const dt = Math.min((now - last) / 1000, 1 / 30);
      last = now;
      at.vx += ((to.x - at.x) * 210 - at.vx * 25) * dt;
      at.vy += ((to.y - at.y) * 210 - at.vy * 25) * dt;
      at.x += at.vx * dt;
      at.y += at.vy * dt;
      const resting = Math.hypot(to.x - at.x, to.y - at.y) < 0.2 && Math.hypot(at.vx, at.vy) < 4;
      if (resting) Object.assign(at, to, { vx: 0, vy: 0 });
      draw();
      frame = resting ? 0 : requestAnimationFrame(step);
    };
    const go = (x: number, y: number) => {
      to.x = clamp(x, 0, size.w);
      to.y = clamp(y, 0, size.h);
      if (calm.matches) {
        Object.assign(at, to, { vx: 0, vy: 0 });
        draw();
      } else if (!frame) {
        last = performance.now();
        frame = requestAnimationFrame(step);
      }
    };
    const over = (x: number, y: number) => {
      const i = nearest(places, x, y);
      if (i !== current) {
        current = i;
        report.current(i);
      }
    };
    /** Let go: stay on what is being looked at, pulled fully onto its place. */
    const settle = () => {
      const p = places[nearest(places, to.x, to.y)];
      go(clamp(to.x, p.x + p.w * 0.12, p.x + p.w * 0.88), clamp(to.y, p.y + p.h * 0.12, p.y + p.h * 0.88));
      over(to.x, to.y);
    };
    const centre = (i: number) => {
      const p = places[i];
      current = i;
      go(p.x + p.w / 2, p.y + p.h / 2);
    };
    rest.current = centre;

    const measure = () => {
      size = { w: g.clientWidth, h: g.clientHeight, r: l.offsetWidth / 2 };
      places = links.map((a) => ({ x: a.offsetLeft, y: a.offsetTop, w: a.offsetWidth, h: a.offsetHeight }));
      c.style.width = `${size.w * ZOOM}px`;
      c.style.height = `${size.h * ZOOM}px`;
      const p = places[current];
      Object.assign(to, { x: p.x + p.w / 2, y: p.y + p.h / 2 });
      Object.assign(at, to, { vx: 0, vy: 0 });
      draw();
    };
    const resize = new ResizeObserver(measure);
    resize.observe(g);
    measure();

    const local = (e: PointerEvent) => {
      const b = g.getBoundingClientRect();
      return { x: e.clientX - b.left, y: e.clientY - b.top };
    };
    let grip: { dx: number; dy: number; x: number; y: number; moved: boolean } | null = null;
    // Set when a drag ends, so the click that follows it opens nothing.
    let dragged = false;

    const down = (e: PointerEvent) => {
      dragged = false;
      if (e.pointerType === "mouse") return;
      const p = local(e);
      grip = { dx: at.x - p.x, dy: at.y - p.y, x: p.x, y: p.y, moved: false };
      l.setPointerCapture(e.pointerId);
    };
    const move = (e: PointerEvent) => {
      const p = local(e);
      if (e.pointerType === "mouse") {
        go(p.x, p.y);
        over(p.x, p.y);
        return;
      }
      if (!grip) return;
      if (!grip.moved && Math.hypot(p.x - grip.x, p.y - grip.y) < TAP) return;
      grip.moved = true;
      go(p.x + grip.dx, p.y + Math.min(grip.dy, -FINGER_LIFT));
      over(to.x, to.y);
    };
    const up = () => {
      if (!grip) return;
      dragged = grip.moved;
      grip = null;
      if (dragged) settle();
    };
    const leave = (e: PointerEvent) => {
      if (e.pointerType === "mouse") settle();
    };
    // A tap on the glass opens the piece it is over, as a tap beside it does.
    const click = () => {
      if (!dragged) links[current]?.click();
    };

    l.addEventListener("pointerdown", down);
    l.addEventListener("pointerup", up);
    l.addEventListener("pointercancel", up);
    l.addEventListener("click", click);
    g.addEventListener("pointermove", move);
    g.addEventListener("pointerleave", leave);
    return () => {
      cancelAnimationFrame(frame);
      resize.disconnect();
      l.removeEventListener("pointerdown", down);
      l.removeEventListener("pointerup", up);
      l.removeEventListener("pointercancel", up);
      l.removeEventListener("click", click);
      g.removeEventListener("pointermove", move);
      g.removeEventListener("pointerleave", leave);
    };
  }, [on, grid, lens, copy]);

  return useCallback((i: number) => rest.current(i), []);
}
