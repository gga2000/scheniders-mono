import { describe, expect, it } from "vitest";
import { inkPoint, type InkPoint } from "./ink";

function stroke(step: number): InkPoint {
  let p = inkPoint(undefined, 0, 0, 0);
  for (let i = 1; i <= 40; i++) p = inkPoint(p, i * step, 0, i * 10);
  return p;
}

describe("ink", () => {
  it("runs thin when the pen is fast and wide when it is slow", () => {
    expect(stroke(40).w).toBeCloseTo(1.5, 1);
    expect(stroke(0.5).w).toBeGreaterThan(4.8);
  });
  it("changes width a little at a time", () => {
    const start = inkPoint(undefined, 0, 0, 0);
    expect(Math.abs(inkPoint(start, 400, 0, 1).w - start.w)).toBeLessThan(0.6);
  });
});
