import { describe, expect, it } from "vitest";
import { inkPoint, type InkPoint, type Tool } from "./ink";

function stroke(tool: Tool, step: number): InkPoint {
  let p = inkPoint(undefined, 0, 0, 0, tool);
  for (let i = 1; i <= 40; i++) p = inkPoint(p, i * step, 0, i * 10, tool);
  return p;
}

describe("ink", () => {
  it("runs thin when the pen is fast and wide when it is slow", () => {
    expect(stroke("pen", 40).w).toBeCloseTo(1.5, 1);
    expect(stroke("pen", 0.5).w).toBeGreaterThan(4.8);
  });
  it("changes width a little at a time", () => {
    const start = inkPoint(undefined, 0, 0, 0, "pen");
    expect(Math.abs(inkPoint(start, 400, 0, 1, "pen").w - start.w)).toBeLessThan(0.6);
  });
  it("keeps a marker one width", () => {
    expect(stroke("marker", 40).w).toBe(17);
  });
});
