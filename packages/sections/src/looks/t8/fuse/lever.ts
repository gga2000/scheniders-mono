// The big lever on the box, apart from what is drawn. It lies on one side or
// the other, never between: dragged past the middle it falls over by its own
// weight, strikes its stop and bounces once. The page is told at the strike.

import type { PointerEvent } from "react";
import { quiet, since } from "../motion";

/** How far to each side it lies, in degrees from straight up. */
const LIES = 47;
/** Its weight, and how much of a strike it gives back. */
const WEIGHT = 2900;
const BOUNCE = 0.3;

export interface Lever {
  /** Until it is touched it twitches now and then; a page scrolled past it throws it. */
  start: (stage: HTMLElement) => () => void;
  toggle: () => void;
  onPointerDown: (e: PointerEvent<HTMLElement>) => void;
  onPointerMove: (e: PointerEvent<HTMLElement>) => void;
  onPointerUp: () => void;
  /** The page took the finger to scroll: it falls back to where it lay. */
  onPointerCancel: () => void;
}

/** `on` is the side where the light is: 1 to the right, -1 to the left. */
export function makeLever(on: 1 | -1, hub: () => HTMLElement | null, draw: (angle: number) => void, onStrike: (lit: boolean) => void): Lever {
  let side = -on;
  let told = side;
  let angle = side * LIES;
  let speed = 0;
  let frame = 0;
  let last = 0;
  let touched = false;
  let held: { from: number; angle: number; far: number } | null = null;

  const step = (t: number) => {
    const dt = since(last, t, 0.032);
    last = t;
    speed += side * WEIGHT * dt;
    angle += speed * dt;
    let rest = false;
    if (angle * side >= LIES) {
      angle = side * LIES;
      if (told !== side) {
        told = side;
        navigator.vibrate?.(16);
        onStrike(side === on);
      }
      rest = Math.abs(speed) < 90;
      speed = rest ? 0 : -speed * BOUNCE;
    }
    draw(angle);
    frame = rest ? 0 : requestAnimationFrame(step);
  };
  const fall = () => {
    cancelAnimationFrame(frame);
    if (quiet()) {
      angle = side * LIES;
      draw(angle);
      if (told !== side) onStrike(side === on);
      told = side;
      return;
    }
    last = performance.now();
    frame = requestAnimationFrame(step);
  };

  const angleAt = (e: PointerEvent<HTMLElement>) => {
    const box = hub()?.getBoundingClientRect();
    if (!box) return 0;
    return (Math.atan2(e.clientX - (box.left + box.width / 2), box.top + box.height / 2 - e.clientY) * 180) / Math.PI;
  };
  const toggle = () => {
    touched = true;
    side = -side;
    fall();
  };

  return {
    start: (stage) => {
      const twitch = window.setInterval(() => {
        const { top, bottom } = stage.getBoundingClientRect();
        if (touched || held || frame || quiet() || document.hidden || bottom < 0 || top > window.innerHeight) return;
        speed = -side * 260;
        fall();
      }, 2600);
      const passed = () => {
        if (touched || side === on || stage.getBoundingClientRect().bottom > window.innerHeight * 0.66) return;
        toggle();
      };
      window.addEventListener("scroll", passed, { passive: true });
      return () => {
        clearInterval(twitch);
        window.removeEventListener("scroll", passed);
        cancelAnimationFrame(frame);
        frame = 0;
      };
    },
    toggle,
    onPointerDown: (e) => {
      touched = true;
      cancelAnimationFrame(frame);
      frame = 0;
      speed = 0;
      held = { from: angleAt(e), angle, far: 0 };
      e.currentTarget.setPointerCapture(e.pointerId);
    },
    onPointerMove: (e) => {
      if (!held) return;
      const by = angleAt(e) - held.from;
      held.far = Math.max(held.far, Math.abs(by));
      angle = Math.min(LIES, Math.max(-LIES, held.angle + by));
      draw(angle);
      // Over the middle: it takes itself the rest of the way.
      if (angle * side < -5) {
        held = null;
        side = -side;
        speed = side * 200;
        fall();
      }
    },
    onPointerUp: () => {
      if (!held) return;
      const pressed = held.far < 4;
      held = null;
      if (pressed) toggle();
      else fall();
    },
    onPointerCancel: () => {
      if (!held) return;
      held = null;
      fall();
    },
  };
}
