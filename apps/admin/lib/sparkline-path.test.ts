import { describe, expect, it } from "vitest";
import { sparklinePath, sparklineTop } from "./sparkline-path";

describe("sparkline", () => {
  // The tops recharts-scale 0.4 gives for [0, max] with five ticks.
  it.each([[1, 1], [3, 3], [7, 8], [10, 12], [11, 12], [19, 20], [41, 60], [101, 120], [999, 1000], [34750, 36000], [1_250_000, 1_400_000]])(
    "rounds the top of the scale for %d to %d",
    (max, top) => expect(sparklineTop(max)).toBeCloseTo(top, 6),
  );

  it("draws nothing for one value and a line along the bottom for only zeros", () => {
    expect(sparklinePath([5])).toBeNull();
    expect(sparklinePath([0, 0, 0])?.d).toBe("M0,1C0.3333,1,0.6667,1,1,1C1.3333,1,1.6667,1,2,1");
  });

  it("runs from zero at the bottom to the top, through every value", () => {
    const line = sparklinePath([0, 12, 6]);
    expect(line?.width).toBe(2);
    expect(line?.d).toMatch(/^M0,1C.*,1,0C.*,2,0\.5$/);
  });
});
