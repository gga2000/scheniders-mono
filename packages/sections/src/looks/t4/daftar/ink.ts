export type Tool = "pen" | "pencil" | "marker";

export interface InkPoint {
  x: number;
  y: number;
  /** When it was drawn, ms. */
  t: number;
  /** How wide the line is here, px. */
  w: number;
}

const WIDTHS: Record<Tool, { slow: number; fast: number }> = {
  pen: { slow: 5.2, fast: 1.5 },
  pencil: { slow: 2.2, fast: 1.5 },
  marker: { slow: 17, fast: 17 },
};

/** Faster than this (px per ms) and the nib is at its thinnest. */
const FAST = 2.2;

/** The next point of a stroke: a nib lays a wide line when it goes slowly
 *  and a thin one when it runs, and never jumps from one to the other. */
export function inkPoint(prev: InkPoint | undefined, x: number, y: number, t: number, tool: Tool): InkPoint {
  const { slow, fast } = WIDTHS[tool];
  if (!prev) return { x, y, t, w: (slow + fast) / 2 };
  const speed = Math.hypot(x - prev.x, y - prev.y) / Math.max(1, t - prev.t);
  const wanted = slow + (fast - slow) * Math.min(1, speed / FAST);
  return { x, y, t, w: prev.w + (wanted - prev.w) * 0.25 };
}
