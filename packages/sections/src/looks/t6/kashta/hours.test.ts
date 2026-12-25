import { describe, expect, it } from "vitest";
import { HOURS, LAST, clockAt, photoAt, sandAt, stays, thereAt } from "./hours";

const steps = Array.from({ length: LAST * 100 + 1 }, (_, i) => i / 100);

describe("the night at the camp", () => {
  it("runs from sunset to morning on a twelve-hour clock, never backwards", () => {
    expect(HOURS.map((_, i) => clockAt(i))).toEqual(["5:40", "8:30", "1:00", "6:30"]);
    let last = 0;
    let turns = 0;
    for (const at of steps) {
      const [h, m] = clockAt(at).split(":").map(Number);
      expect(m).toBeLessThan(60);
      const now = (h % 12) * 60 + m;
      if (now < last) turns++;
      last = now;
    }
    expect(turns).toBe(1);
  });

  it("never lays one hour's words over another's", () => {
    for (const at of steps) expect(HOURS.filter((_, i) => thereAt(i, i, at) > 0).length, `at ${at}`).toBeLessThanOrEqual(1);
    HOURS.forEach((_, i) => expect(thereAt(i, i, i)).toBe(1));
  });

  it("always has a photo that covers the camp", () => {
    HOURS.forEach((_, i) => expect(photoAt(i, i)).toBe(1));
    expect(photoAt(0, 2.5)).toBe(1);
    expect(sandAt(0)).toBe("rgb(126 62 42)");
    expect(sandAt(LAST)).toBe("rgb(198 133 95)");
  });
});

describe("the products along the night", () => {
  it("each hour has its own when the shop has enough", () => {
    expect(stays(["tent", "grill", "lamp", "kettle"])).toEqual([
      { thing: "tent", from: 0, to: 0 },
      { thing: "grill", from: 1, to: 1 },
      { thing: "lamp", from: 2, to: 2 },
      { thing: "kettle", from: 3, to: 3 },
    ]);
  });

  it("a small shop's last one stays till the morning, without going away between", () => {
    expect(stays(["tent", "grill", null, null])).toEqual([
      { thing: "tent", from: 0, to: 0 },
      { thing: "grill", from: 1, to: 3 },
    ]);
    for (const at of steps) expect(thereAt(0, LAST, at)).toBe(1);
    for (const at of steps.filter((x) => x >= 1)) expect(thereAt(1, LAST, at)).toBe(1);
  });

  it("an empty shop has none", () => {
    expect(stays([null, null, null, null])).toEqual([]);
  });
});
