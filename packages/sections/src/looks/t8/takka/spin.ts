// The turning of the phone, apart from what is drawn with it. The angle
// never touches React: the page is only told when a new cover goes on, and
// that happens while the screen side hides it.

import type { KeyboardEvent, PointerEvent } from "react";

const TURN = 360;
/** Finger or mouse: this many degrees for every pixel. */
const PER_PIXEL = 0.62;

export const around = (i: number, n: number) => ((i % n) + n) % n;
export const quiet = () => window.matchMedia("(prefers-reduced-motion:reduce)").matches;

export interface Spin {
  /** Draws once and shows, a moment later, that the phone turns. */
  start: () => () => void;
  /** Turn once and come back in this cover. */
  wear: (cover: number) => void;
  onPointerDown: (e: PointerEvent<HTMLElement>) => void;
  onPointerMove: (e: PointerEvent<HTMLElement>) => void;
  onPointerUp: () => void;
  onKeyDown: (e: KeyboardEvent<HTMLElement>) => void;
}

export function makeSpin(count: number, draw: (angle: number, cover: number) => void, onCover: (cover: number) => void): Spin {
  let angle = 0;
  let speed = 0;
  let turn = 0;
  let cover = 0;
  let next: number | null = null;
  let frame = 0;
  let held: { x: number; at: number; moved: number } | null = null;
  let touched = false;

  const show = () => {
    // Past half a turn the back is out of sight: the next cover goes on.
    const now = Math.round(angle / TURN);
    if (now !== turn) {
      cover = next ?? around(cover + (now > turn ? 1 : -1), count);
      next = null;
      turn = now;
      onCover(cover);
    }
    draw(angle, cover);
  };

  /** Run to `to` like a wheel that is caught: fast, then soft into place. */
  const settle = (to: number, stiff = 58, damp = 13.5) => {
    cancelAnimationFrame(frame);
    if (quiet()) {
      angle = to;
      speed = 0;
      show();
      return;
    }
    let last = performance.now();
    const step = (t: number) => {
      const dt = Math.min(0.032, (t - last) / 1000);
      last = t;
      speed += (stiff * (to - angle) - damp * speed) * dt;
      angle += speed * dt;
      const there = Math.abs(to - angle) < 0.15 && Math.abs(speed) < 2;
      if (there) {
        angle = to;
        speed = 0;
      }
      show();
      if (!there) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
  };

  const wear = (chosen: number) => {
    touched = true;
    if (chosen === cover && next === null) return;
    next = chosen;
    navigator.vibrate?.(8);
    speed = Math.max(speed, 520);
    settle((turn + 1) * TURN, 46, 11.5);
  };

  return {
    start: () => {
      show();
      const hint = quiet()
        ? 0
        : window.setTimeout(() => {
            if (touched) return;
            speed = 420;
            settle(0, 42, 7);
          }, 1300);
      return () => {
        clearTimeout(hint);
        cancelAnimationFrame(frame);
      };
    },
    wear,
    onPointerDown: (e) => {
      touched = true;
      cancelAnimationFrame(frame);
      speed = 0;
      held = { x: e.clientX, at: performance.now(), moved: 0 };
      e.currentTarget.setPointerCapture(e.pointerId);
    },
    onPointerMove: (e) => {
      if (!held) return;
      const by = (e.clientX - held.x) * PER_PIXEL;
      const t = performance.now();
      const dt = Math.max(8, t - held.at) / 1000;
      angle += by;
      speed = speed * 0.55 + (by / dt) * 0.45;
      held = { x: e.clientX, at: t, moved: held.moved + Math.abs(by) };
      show();
    },
    onPointerUp: () => {
      if (!held) return;
      const { at, moved } = held;
      held = null;
      if (performance.now() - at > 90) speed = 0;
      // A press that never moved means «next»; a push carries on as far as it was hard.
      const tapped = moved < 4;
      if (tapped) speed = 560;
      const reach = Math.round((angle + speed * 0.42) / TURN);
      const to = tapped ? turn + 1 : Math.min(turn + 3, Math.max(turn - 3, reach));
      if (to !== turn) navigator.vibrate?.(8);
      settle(to * TURN);
    },
    onKeyDown: (e) => {
      const by = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
      if (by === 0) return;
      e.preventDefault();
      wear(around(cover + by, count));
    },
  };
}
