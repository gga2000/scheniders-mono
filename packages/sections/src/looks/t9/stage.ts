"use client";

// Where a t9 opening is drawn: which of its pictures this window shows, and
// a canvas that is made anew whenever its place changes size, so a turned
// phone or a dragged window never leaves a stretched picture behind.

import { useSyncExternalStore } from "react";

const WIDE = "(min-width:1024px)";

const watch = (changed: () => void) => {
  const wide = window.matchMedia(WIDE);
  wide.addEventListener("change", changed);
  return () => wide.removeEventListener("change", changed);
};

/** A computer's wide window; the server draws the phone's. */
export const useWide = (): boolean =>
  useSyncExternalStore(
    watch,
    () => window.matchMedia(WIDE).matches,
    () => false,
  );

/** Waits for the title font, for words that a canvas will draw. Only the first
 *  name in the list is asked for: the last ones are the phone's own fonts, and
 *  one that a phone does not have would fail them all. */
export const titleFont = (host: HTMLElement, words: string, weight: number): Promise<unknown> =>
  document.fonts.load(`${weight} 40px ${getComputedStyle(host).fontFamily.split(",")[0]}`, words).catch(() => null);

export interface Size {
  w: number;
  h: number;
  dpr: number;
}

/** Builds a drawing on a fresh canvas inside `host`. A drawing that cannot be
 *  made (no WebGL, a photo that never came) leaves what was under it. */
export function drawingIn<D extends { free(): void }>(
  host: HTMLElement,
  make: (canvas: HTMLCanvasElement, size: Size) => Promise<D | null>,
  shown: (drawing: D | null) => void,
): () => void {
  let turn = 0;
  let live: { canvas: HTMLCanvasElement; drawing: D } | null = null;
  let built = "";
  let later = 0;

  const drop = () => {
    live?.drawing.free();
    live?.canvas.remove();
    live = null;
  };
  const build = async () => {
    const w = host.clientWidth;
    const h = host.clientHeight;
    if (!w || !h || built === `${w}x${h}`) return;
    built = `${w}x${h}`;
    const mine = ++turn;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    canvas.className = "absolute inset-0 h-full w-full";
    host.append(canvas);
    let drawing: D | null = null;
    try {
      drawing = await make(canvas, { w, h, dpr });
    } catch (e) {
      console.warn("drawing", e);
    }
    if (mine !== turn || !drawing) {
      drawing?.free();
      canvas.remove();
      if (mine === turn) shown(null);
      return;
    }
    drop();
    live = { canvas, drawing };
    shown(drawing);
  };

  const size = new ResizeObserver(() => {
    window.clearTimeout(later);
    later = window.setTimeout(() => void build(), live ? 180 : 0);
  });
  size.observe(host);
  return () => {
    turn++;
    window.clearTimeout(later);
    size.disconnect();
    drop();
  };
}
