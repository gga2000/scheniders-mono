export interface InkPoint {
  x: number;
  y: number;
  /** When it was drawn, ms. */
  t: number;
  /** How wide the line is here, px. */
  w: number;
}

const SLOW_WIDTH = 5.2;
const FAST_WIDTH = 1.5;
/** Faster than this (px per ms) and the nib is at its thinnest. */
const FAST = 2.2;

/** The next point of a stroke: a nib lays a wide line when it goes slowly
 *  and a thin one when it runs, and never jumps from one to the other. */
export function inkPoint(prev: InkPoint | undefined, x: number, y: number, t: number): InkPoint {
  if (!prev) return { x, y, t, w: (SLOW_WIDTH + FAST_WIDTH) / 2 };
  const speed = Math.hypot(x - prev.x, y - prev.y) / Math.max(1, t - prev.t);
  const wanted = SLOW_WIDTH + (FAST_WIDTH - SLOW_WIDTH) * Math.min(1, speed / FAST);
  return { x, y, t, w: prev.w + (wanted - prev.w) * 0.25 };
}
