"use client";

// Real mist, filmed on black: thirty frames in one picture, drawn over the
// page with `screen`, so black is nothing and light is light. One spray is
// a jet, a cloud and a slow clearing.

import { useCallback, useEffect, useRef, type RefObject } from "react";

const SHEET = "/example-products/looks/t3_mist/mist.webp";
const COLS = 6;
export const MIST_W = 300;
export const MIST_H = 400;
/** Where the jet leaves the pump, as a share of a frame. */
export const NOZZLE = { x: 0.68, y: 0.8 };

/** [milliseconds, frame]: the jet is quick, the clearing takes its time. */
const PACE = [
  [0, 0],
  [380, 10],
  [820, 15],
  [1300, 20],
  [2150, 29],
] as const;
const LENGTH = PACE[PACE.length - 1][0];
/** The cloud is thickest here: what it hides may change. */
export const COVERED_AT = 620;

const frameAt = (ms: number) => {
  const i = Math.max(1, PACE.findIndex(([t]) => ms <= t));
  const [t0, f0] = PACE[i - 1];
  const [t1, f1] = PACE[i];
  return f0 + ((f1 - f0) * (ms - t0)) / (t1 - t0);
};

/** A canvas that can spray. `load` fetches the frames ahead of the press. An
 *  app that is not the storefront serves the picture from its own `src`. */
export function useMist(canvasRef: RefObject<HTMLCanvasElement | null>, src: string = SHEET) {
  const sheet = useRef<Promise<HTMLImageElement> | null>(null);
  const raf = useRef(0);

  const load = useCallback(() => {
    sheet.current ??= new Promise((resolve, reject) => {
      const img = new window.Image();
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = src;
    });
    return sheet.current;
  }, [src]);

  useEffect(() => () => cancelAnimationFrame(raf.current), []);

  const spray = useCallback(async () => {
    const img = await load();
    const g = canvasRef.current?.getContext("2d");
    if (!g) return;
    cancelAnimationFrame(raf.current);
    const start = performance.now();
    const frame = (n: number, alpha: number) => {
      g.globalAlpha = alpha;
      g.drawImage(img, (n % COLS) * MIST_W, Math.floor(n / COLS) * MIST_H, MIST_W, MIST_H, 0, 0, MIST_W, MIST_H);
    };
    const draw = (now: number) => {
      const ms = now - start;
      g.globalAlpha = 1;
      g.globalCompositeOperation = "source-over";
      g.fillStyle = "#000";
      g.fillRect(0, 0, MIST_W, MIST_H);
      if (ms >= LENGTH) return;
      const at = Math.max(0, frameAt(ms));
      const n = Math.floor(at);
      const out = Math.min(1, (LENGTH - ms) / 400);
      g.globalCompositeOperation = "lighter";
      frame(n, (1 - (at - n)) * out);
      if (n + 1 < 30) frame(n + 1, (at - n) * out);
      // The sun is warm, so the mist is.
      g.globalAlpha = 1;
      g.globalCompositeOperation = "multiply";
      g.fillStyle = "#fff0d4";
      g.fillRect(0, 0, MIST_W, MIST_H);
      raf.current = requestAnimationFrame(draw);
    };
    raf.current = requestAnimationFrame(draw);
  }, [canvasRef, load]);

  return { load, spray };
}
