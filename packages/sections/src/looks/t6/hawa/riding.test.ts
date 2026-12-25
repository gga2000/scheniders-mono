import { describe, expect, it } from "vitest";
import { placeOf, restAfter } from "./riding";

describe("the ride along the wall", () => {
  it("the next things come from the right, one after another, and come round again", () => {
    expect([0, 1, 2, 3].map((stop) => placeOf(stop, 0, 4))).toEqual([0, 1, 2, 3]);
    expect([0, 1, 2, 3].map((stop) => placeOf(stop, 2, 4))).toEqual([2, 3, 0, 1]);
  });

  it("the one just passed leaves on the left before it comes round", () => {
    expect(placeOf(0, 0.5, 4)).toBeCloseTo(-0.5);
    expect(placeOf(3, 3.25, 4)).toBeCloseTo(-0.25);
  });

  it("always stops at a whole stop further on, further the faster it goes", () => {
    expect(restAfter(0, 0)).toBe(1);
    expect(restAfter(0.4, 0.2)).toBe(1);
    expect(restAfter(1.2, 1.9)).toBeGreaterThan(restAfter(1.2, 0.5));
    for (const speed of [0, 0.3, 0.9, 1.6, 1.9]) expect(Number.isInteger(restAfter(2.3, speed))).toBe(true);
  });
});
