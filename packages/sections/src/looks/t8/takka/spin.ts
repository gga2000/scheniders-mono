// The turning of the phone, apart from what is drawn with it. The angle
// never touches React: the page is only told when a new cover goes on, and
// that happens while the screen side hides it.

import type { KeyboardEvent, PointerEvent } from "react";
import { quiet, since } from "../motion";

const TURN = 360;
/** Finger or mouse: this many degrees for every pixel. */
const PER_PIXEL = 0.62;
/** A push this far, in degrees, brings the next cover even when it was slow. */
const ENOUGH = 60;
/** A press that began on a sample or a word is a push after this many pixels. */
const SLACK = 12;

export const around = (i: number, n: number) => ((i % n) + n) % n;

export interface Spin {
  /** Draws once and shows, a moment later, that the phone turns. */
  start: () => () => void;
  /** Draws it where it stands: in the editor its covers change under it. */
  refresh: () => void;
  /** Turn once and come back in this cover, also when it has it on already. */
  wear: (cover: number) => void;
  onPointerDown: (e: PointerEvent<HTMLElement>) => void;
  onPointerMove: (e: PointerEvent<HTMLElement>) => void;
  onPointerUp: () => void;
  /** The page took the finger to scroll: the phone stays in its cover. */
  onPointerCancel: () => void;
  onKeyDown: (e: KeyboardEvent<HTMLElement>) => void;
}

export function makeSpin(count: () => number, draw: (angle: number, cover: number) => void, onCover: (cover: number) => void): Spin {
  let angle = 0;
  let speed = 0;
  let turn = 0;
  let cover = 0;
  let next: number | null = null;
  let frame = 0;
  /** `from` is the turn it began on; `sure` once it is a push, not a press on something else. */
  let held: { x: number; at: number; moved: number; from: number; sure: boolean } | null = null;
  let touched = false;

  const show = () => {
    // Past half a turn the back is out of sight: the next cover goes on.
    const now = Math.round(angle / TURN);
    if (now !== turn) {
      cover = next ?? around(cover + (now > turn ? 1 : -1), count());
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
      const dt = since(last, t, 0.032);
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
    // On its way back in it: the second of two quick taps.
    if (chosen === cover && next === null && angle !== turn * TURN) return;
    next = chosen;
    navigator.vibrate?.(8);
    speed = Math.max(speed, 520);
    settle((turn + 1) * TURN, 46, 11.5);
  };

  const take = (e: PointerEvent<HTMLElement>) => {
    touched = true;
    cancelAnimationFrame(frame);
    speed = 0;
    e.currentTarget.setPointerCapture(e.pointerId);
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
    refresh: () => {
      if (cover >= count()) {
        cover = 0;
        onCover(cover);
      }
      draw(angle, cover);
    },
    wear,
    onPointerDown: (e) => {
      const sure = (e.target as Element).closest("[role=slider]") !== null;
      held = { x: e.clientX, at: performance.now(), moved: 0, from: turn, sure };
      if (sure) take(e);
    },
    onPointerMove: (e) => {
      if (!held) return;
      // Let go outside the scene, before it was a push.
      if (e.buttons === 0) held = null;
      else if (!held.sure) {
        if (Math.abs(e.clientX - held.x) < SLACK) return;
        held = { x: e.clientX, at: performance.now(), moved: SLACK, from: turn, sure: true };
        take(e);
      } else {
        const by = (e.clientX - held.x) * PER_PIXEL;
        const t = performance.now();
        const dt = Math.max(8, t - held.at) / 1000;
        angle += by;
        speed = speed * 0.55 + (by / dt) * 0.45;
        held = { ...held, x: e.clientX, at: t, moved: held.moved + Math.abs(by) };
        show();
      }
    },
    onPointerUp: () => {
      if (!held) return;
      const { at, moved, from, sure } = held;
      held = null;
      if (!sure) return;
      if (performance.now() - at > 90) speed = 0;
      // A press that never moved means «next»; a push carries on as far as it was hard.
      const tapped = moved < 4;
      if (tapped) speed = 560;
      const far = angle + speed * 0.42 - from * TURN;
      const turns = Math.abs(far) < ENOUGH ? 0 : Math.sign(far) * Math.min(3, Math.max(1, Math.round(Math.abs(far) / TURN)));
      const to = from + (tapped ? 1 : turns);
      if (to !== from) navigator.vibrate?.(8);
      settle(to * TURN);
    },
    onPointerCancel: () => {
      if (held?.sure) settle(held.from * TURN);
      held = null;
    },
    onKeyDown: (e) => {
      const by = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
      if (by === 0) return;
      e.preventDefault();
      wear(around(cover + by, count()));
    },
  };
}
