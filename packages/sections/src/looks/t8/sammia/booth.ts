// The volume knob in the photo and what it drives, apart from what is drawn.
// The knob's angle never touches React: the page is only told when it passes
// a whole number, and the drawing is handed the angle and the beat.

import type { KeyboardEvent, PointerEvent } from "react";
import { quiet, since } from "../motion";
import { beatAt } from "./drum";

export const LOUDEST = 10;
/** The knob goes from a little after seven o'clock to a little before five. */
const FIRST = -135;
const EACH = 27;
export const angleOf = (level: number) => FIRST + EACH * level;

/** Which of the look's words a number stands under. Silence has a word of its own; the others share the ten steps. */
export const bandAt = (level: number, count: number) => Math.min(count - 1, Math.ceil((level * (count - 1)) / LOUDEST));

export interface Booth {
  /** Watches the stage; the knob then turns itself up to `to`. */
  start: (stage: HTMLElement, to: number) => () => void;
  onPointerDown: (e: PointerEvent<HTMLElement>) => void;
  onPointerMove: (e: PointerEvent<HTMLElement>) => void;
  onPointerUp: () => void;
  /** The page took the finger to scroll: it stays as loud as it was. */
  onPointerCancel: () => void;
  onKeyDown: (e: KeyboardEvent<HTMLElement>) => void;
}

const clamp = (n: number) => Math.min(LOUDEST, Math.max(0, n));
const turned = (from: number, to: number) => ((((to - from + 180) % 360) + 360) % 360) - 180;

export function makeBooth(draw: (at: number, beat: number, still: boolean) => void, onLevel: (level: number) => void, onSeen: (seen: boolean) => void): Booth {
  let at = 0;
  let to = 0;
  let level = -1;
  let frame = 0;
  let seen = false;
  let touched = false;
  let last = 0;
  let held: { angle: number; x: number; middle: boolean; far: number; was: number } | null = null;

  const step = (t: number) => {
    const dt = since(last, t, 0.05);
    last = t;
    if (!held) at += (to - at) * (1 - Math.exp(-dt * 9));
    if (Math.abs(to - at) < 0.004) at = to;
    const whole = Math.round(at);
    if (whole !== level) {
      level = whole;
      onLevel(level);
      if (held) navigator.vibrate?.(5);
    }
    const still = quiet();
    draw(at, still ? 0 : beatAt(t), still);
    // Silent and at rest: nothing to draw until it is touched again.
    frame = seen && (held || at !== to || (at > 0 && !still)) ? requestAnimationFrame(step) : 0;
  };
  const wake = () => {
    if (frame || !seen) return;
    last = performance.now();
    frame = requestAnimationFrame(step);
  };

  const angleAt = (e: PointerEvent<HTMLElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const [dx, dy] = [e.clientX - (box.left + box.width / 2), e.clientY - (box.top + box.height / 2)];
    return { angle: (Math.atan2(dx, -dy) * 180) / Math.PI, middle: Math.hypot(dx, dy) < box.width * 0.2, half: box.width / 2 };
  };

  return {
    start: (stage, first) => {
      if (quiet()) at = to = first;
      const eye = new IntersectionObserver(([entry]) => {
        seen = entry.isIntersecting;
        onSeen(seen);
        wake();
      });
      eye.observe(stage);
      const up = window.setTimeout(() => {
        if (touched) return;
        to = first;
        wake();
      }, 900);
      return () => {
        clearTimeout(up);
        eye.disconnect();
        cancelAnimationFrame(frame);
        frame = 0;
      };
    },
    onPointerDown: (e) => {
      touched = true;
      const { angle, middle } = angleAt(e);
      held = { angle, middle, x: e.clientX, far: 0, was: Math.round(to) };
      to = at;
      e.currentTarget.setPointerCapture(e.pointerId);
      wake();
    },
    onPointerMove: (e) => {
      if (!held) return;
      const { angle, half } = angleAt(e);
      // From its rim it turns as a knob does; from its middle, sideways.
      const by = held.middle ? ((e.clientX - held.x) / half) * 60 : turned(held.angle, angle);
      at = clamp(at + by / EACH);
      to = at;
      held = { ...held, angle, x: e.clientX, far: held.far + Math.abs(by) };
    },
    onPointerUp: () => {
      if (!held) return;
      const { angle, far, middle } = held;
      held = null;
      // A press that never turned: the mark goes where it was pressed, and a
      // press in the middle is one louder, or silent after the loudest.
      if (far < 4) to = middle ? (Math.round(at) >= LOUDEST ? 0 : Math.round(at) + 1) : clamp(Math.round((angle - FIRST) / EACH));
      else to = Math.round(at);
      wake();
    },
    onPointerCancel: () => {
      if (!held) return;
      to = held.was;
      held = null;
      wake();
    },
    onKeyDown: (e) => {
      const by = e.key === "ArrowUp" || e.key === "ArrowRight" ? 1 : e.key === "ArrowDown" || e.key === "ArrowLeft" ? -1 : 0;
      if (by === 0) return;
      e.preventDefault();
      touched = true;
      to = clamp(Math.round(to) + by);
      wake();
    },
  };
}
