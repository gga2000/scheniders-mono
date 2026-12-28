// The trackpad of the photographed laptop, apart from what is drawn: a finger
// on it moves the arrow across the screen, a tap presses what is under the
// arrow. A mouse over the screen moves the same arrow. Nothing here touches
// React; what is pressed is a real link or button.

import type { PointerEvent } from "react";
import { quiet } from "../motion";

/** The arrow runs this much further than the finger, as on a real one. */
const GAIN = 1.7;
/** A press shorter and stiller than this is a tap. */
const TAP = { ms: 260, px: 9 };

export interface Pad {
  /** Shows, a moment after the lid is up, where the arrow can go. */
  start: (after: number) => () => void;
  onPointerDown: (e: PointerEvent<HTMLElement>) => void;
  onPointerMove: (e: PointerEvent<HTMLElement>) => void;
  onPointerUp: (e: PointerEvent<HTMLElement>) => void;
  onPointerCancel: () => void;
  /** The mouse, or a finger, on the screen itself. A finger needs no arrow:
   *  it goes until the trackpad is used, or it would lie on a price. */
  over: (e: PointerEvent<HTMLElement>) => void;
}

export function makePad(parts: () => { screen: HTMLElement | null; arrow: HTMLElement | null }, onUsed: () => void): Pad {
  // Where the arrow's tip is, in parts of the screen.
  let x = 0.5;
  let y = 0.8;
  let held: { x: number; y: number; at: number; far: number } | null = null;
  let used = false;
  let frame = 0;

  const under = () => {
    const { screen } = parts();
    if (!screen) return null;
    const box = screen.getBoundingClientRect();
    const [px, py] = [box.left + x * box.width, box.top + y * box.height];
    const hits = [...screen.querySelectorAll<HTMLElement>("a,button")].filter((el) => {
      const r = el.getBoundingClientRect();
      return !el.closest("[inert]") && px >= r.left && px <= r.right && py >= r.top && py <= r.bottom;
    });
    return hits.at(-1) ?? null;
  };

  const show = () => {
    const { screen, arrow } = parts();
    if (!screen || !arrow) return;
    arrow.style.left = `${(x * 100).toFixed(2)}%`;
    arrow.style.top = `${(y * 100).toFixed(2)}%`;
    const now = under();
    for (const el of screen.querySelectorAll("[data-under]")) if (el !== now) el.removeAttribute("data-under");
    now?.setAttribute("data-under", "");
  };

  /** Near the side of a row longer than the window, the row moves along. */
  const nudgeRow = () => {
    const row = parts().screen?.querySelector<HTMLElement>("[data-row]");
    if (!row) return;
    const side = x > 0.86 ? 1 : x < 0.14 ? -1 : 0;
    if (side) row.scrollLeft += side * 7;
  };

  const glide = (tx: number, ty: number, ms: number) => {
    const [fx, fy] = [x, y];
    const from = performance.now();
    const step = (t: number) => {
      const k = Math.min(1, (t - from) / ms);
      const e = k < 0.5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2;
      x = fx + (tx - fx) * e;
      y = fy + (ty - fy) * e;
      show();
      if (k < 1 && !used) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
  };

  const take = () => {
    if (used) return;
    used = true;
    cancelAnimationFrame(frame);
    onUsed();
  };

  const keep = (v: number) => Math.min(0.985, Math.max(0.015, v));

  const seen = (is: boolean) => {
    const { arrow } = parts();
    if (arrow) arrow.style.opacity = is ? "" : "0";
  };

  return {
    start: (after) => {
      show();
      const wait = window.setTimeout(() => {
        const { screen } = parts();
        const first = (screen?.querySelector("button > span") ?? screen?.querySelector("button"))?.getBoundingClientRect();
        const box = screen?.getBoundingClientRect();
        if (used || quiet() || !first || !box) return;
        glide((first.left + first.width * 0.76 - box.left) / box.width, (first.top + first.height * 0.2 - box.top) / box.height, 1100);
      }, after);
      return () => {
        window.clearTimeout(wait);
        cancelAnimationFrame(frame);
      };
    },
    onPointerDown: (e) => {
      take();
      seen(true);
      e.currentTarget.setPointerCapture(e.pointerId);
      held = { x: e.clientX, y: e.clientY, at: e.timeStamp, far: 0 };
    },
    onPointerMove: (e) => {
      const box = parts().screen?.getBoundingClientRect();
      if (!held || !box) return;
      const [dx, dy] = [e.clientX - held.x, e.clientY - held.y];
      held = { ...held, x: e.clientX, y: e.clientY, far: held.far + Math.hypot(dx, dy) };
      x = keep(x + (dx * GAIN) / box.width);
      y = keep(y + (dy * GAIN) / box.height);
      nudgeRow();
      show();
    },
    onPointerUp: (e) => {
      const tap = held && e.timeStamp - held.at < TAP.ms && held.far < TAP.px;
      held = null;
      if (!tap) return;
      navigator.vibrate?.(8);
      parts().arrow?.animate([{ scale: 1 }, { scale: 0.8 }, { scale: 1 }], 180);
      under()?.click();
    },
    onPointerCancel: () => {
      held = null;
    },
    over: (e) => {
      const box = parts().screen?.getBoundingClientRect();
      if (!box) return;
      take();
      seen(e.pointerType !== "touch");
      x = keep((e.clientX - box.left) / box.width);
      y = keep((e.clientY - box.top) / box.height);
      show();
    },
  };
}
