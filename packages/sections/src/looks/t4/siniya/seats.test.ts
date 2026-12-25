import { describe, expect, it } from "vitest";
import { plateSize, RING, seatAngle, SEATS } from "./seats";

describe("seats around the table", () => {
  it("goes round in the reading direction", () => {
    expect([0, 1, 2, 3].map((i) => seatAngle(i, 4, false))).toEqual([0, 90, 180, 270]);
    expect(seatAngle(1, 4, true)).toBe(-90);
  });
  it("never lets two plates touch, however many there are", () => {
    for (let n = 2; n <= SEATS; n++) {
      const between = 2 * RING * Math.sin(Math.PI / n);
      expect(plateSize(n)).toBeLessThan(between);
    }
  });
});
