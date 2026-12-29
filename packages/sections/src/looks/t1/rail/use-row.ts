"use client";

// How the brass bar goes along the row of women. A finger moves it with her
// hand and the row comes along; let go, it stops over the nearest one. It is a
// real bar on a real rod: a taller head pushes it up, and it drops on a
// shorter one with a small hop.
//
// Its place along the row (`--at`, in women) and its height over the floor
// (`--head`, in heights of the tallest photo) are the only two things written;
// the stylesheet places everything from them, as it does before this code has
// loaded. A finger that goes up or down scrolls the page (`touch-action`).

import { useEffect, useRef, type RefObject } from "react";
import { headAt } from "./row-height";

/** The spring that brings the bar over someone; softer when it shows itself. */
const PULL = 120;
const DRAG = 19;
const SHOW_PULL = 26;
const SHOW_DRAG = 9;
const SHOW_AFTER = 350;
/** A bar let go of is read this far ahead (seconds of its speed). */
const THROW = 0.12;
/** Finger travel that is still a tap (px). */
const TAP = 6;
/** The drop of the bar, in heights a second, a second, what is left of it in a
 *  hop, and the slowest fall that still hops. */
const GRAVITY = 5.2;
const HOP = 0.34;
const SOFTEST = 0.22;

interface Row {
  /** Each woman's height beside the tallest, the shortest first. */
  scales: number[];
  /** Whom the bar goes to by itself when the row is first seen. */
  first: number;
  rtl: boolean;
}

/** `onStand` hears whom the bar is over, `onChoose` at whom the shopper left it. */
export function useRow(scene: RefObject<HTMLElement | null>, { scales, first, rtl }: Row, onStand: (at: number) => void, onChoose: (at: number) => void) {
  const goal0 = useRef(first);
  useEffect(() => {
    goal0.current = first;
  }, [first]);

  useEffect(() => {
    const el = scene.current;
    const set = el?.querySelector<HTMLElement>("[data-set]");
    const way = el?.querySelector<HTMLElement>("[data-way]");
    if (!el || !set || !way) return;

    const calm = window.matchMedia("(prefers-reduced-motion: reduce)");
    const last = scales.length - 1;
    // Taller women stand further along the line the shop is read in.
    const side = rtl ? -1 : 1;
    const within = (n: number) => Math.min(last, Math.max(0, n));

    let at = 0;
    let speed = 0;
    let goal = 0;
    let high = headAt(0, scales);
    let fall = 0;
    let over = 0;
    let showing = false;
    let touched = false;
    let frame = 0;
    let before = 0;
    let wait = 0;
    let grip: { x: number; from: number; to: number; pulled: boolean } | null = null;
    // The click that ends a pull chooses nobody.
    let spent = false;

    const draw = () => {
      set.style.setProperty("--at", at.toFixed(4));
      set.style.setProperty("--head", high.toFixed(4));
      const now = within(Math.round(at));
      if (now === over) return;
      over = now;
      onStand(now);
    };

    const step = (now: number) => {
      const dt = Math.min(Math.max((now - before) / 1000, 0.001), 1 / 30);
      before = now;
      if (grip?.pulled) {
        speed = speed * 0.5 + ((grip.to - at) / dt) * 0.5;
        at = grip.to;
      } else {
        speed += ((goal - at) * (showing ? SHOW_PULL : PULL) - speed * (showing ? SHOW_DRAG : DRAG)) * dt;
        at += speed * dt;
      }
      const head = headAt(at, scales);
      fall -= GRAVITY * dt;
      high += fall * dt;
      if (high <= head) {
        high = head;
        fall = fall < -SOFTEST ? -fall * HOP : 0;
      }
      const moving = Boolean(grip?.pulled) || Math.abs(goal - at) > 0.0005 || Math.abs(speed) > 0.004 || high > head || fall !== 0;
      if (!moving) {
        at = goal;
        speed = 0;
        showing = false;
      }
      draw();
      frame = moving ? requestAnimationFrame(step) : 0;
    };
    const go = (to: number) => {
      goal = within(to);
      if (calm.matches) {
        at = goal;
        high = headAt(at, scales);
        return draw();
      }
      if (frame) return;
      before = performance.now();
      frame = requestAnimationFrame(step);
    };
    const choose = (to: number) => {
      go(to);
      onChoose(goal);
    };
    const touch = () => {
      touched = true;
      showing = false;
      window.clearTimeout(wait);
    };

    const press = (e: PointerEvent) => {
      spent = false;
      if (e.button !== 0 || !e.isPrimary) return;
      touch();
      grip = { x: e.clientX, from: at, to: at, pulled: false };
    };
    const move = (e: PointerEvent) => {
      if (!grip || !e.isPrimary) return;
      if (!grip.pulled) {
        if (Math.abs(e.clientX - grip.x) < TAP) return;
        Object.assign(grip, { pulled: true, x: e.clientX, from: at });
        el.setPointerCapture(e.pointerId);
        el.dataset.held = "";
      }
      // The bar stays under the finger: `way` is as long as its whole road.
      const reach = Math.max(1, way.offsetWidth / Math.max(1, last));
      grip.to = within(grip.from + (side * (e.clientX - grip.x)) / reach);
      if (!calm.matches) return go(goal);
      at = grip.to;
      high = headAt(at, scales);
      draw();
    };
    const release = () => {
      if (!grip) return;
      const { pulled } = grip;
      grip = null;
      delete el.dataset.held;
      if (!pulled) return;
      spent = true;
      choose(Math.round(at + (calm.matches ? 0 : speed * THROW)));
    };
    const click = (e: MouseEvent) => {
      if (spent) {
        spent = false;
        return;
      }
      const who = e.target instanceof Element ? e.target.closest<HTMLElement>("[data-woman]") : null;
      if (who) choose(Number(who.dataset.woman));
    };
    const key = (e: KeyboardEvent) => {
      const by = { ArrowUp: 1, ArrowDown: -1, ArrowRight: side, ArrowLeft: -side, Home: -last, End: last }[e.key];
      if (!by) return;
      e.preventDefault();
      touch();
      choose(goal + by);
    };

    const stop = new AbortController();
    const { signal } = stop;
    el.addEventListener("pointerdown", press, { signal });
    el.addEventListener("pointermove", move, { signal });
    window.addEventListener("pointerup", release, { signal });
    window.addEventListener("pointercancel", release, { signal });
    el.addEventListener("click", click, { signal });
    el.addEventListener("dragstart", (e) => e.preventDefault(), { signal });
    el.addEventListener("keydown", key, { signal });

    // Seen for the first time, the bar goes along the row by itself: from the
    // shortest to the one in the middle, or to the length she found before.
    const see = new IntersectionObserver(
      ([seen]) => {
        if (!seen.isIntersecting) return;
        see.disconnect();
        if (touched) return;
        wait = window.setTimeout(() => {
          showing = true;
          go(goal0.current);
        }, SHOW_AFTER);
      },
      { threshold: 0.5 },
    );
    if (calm.matches) go(goal0.current);
    else see.observe(el);

    return () => {
      cancelAnimationFrame(frame);
      window.clearTimeout(wait);
      see.disconnect();
      stop.abort();
    };
  }, [scene, scales, rtl, onStand, onChoose]);
}
