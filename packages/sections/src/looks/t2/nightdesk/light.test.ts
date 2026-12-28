// The strip under the desk: every place on it is a light, every light has its
// place, and a button in that light can be read.

import { describe, expect, it } from "vitest";
import { lightAt, lightOf, placeOf, roundFrom, wordsAt } from "./light";

const PLACES = Array.from({ length: 501 }, (_, i) => i / 500);

/** «hsl(h s% l%)» as the browser reads it: red, green and blue, 0 to 1. */
function rgb(hsl: string): [number, number, number] {
  const [h = 0, s = 0, l = 0] = (hsl.match(/[\d.]+/g) ?? []).map(Number);
  const a = (s / 100) * Math.min(l / 100, 1 - l / 100);
  const part = (n: number) => {
    const k = (n + h / 30) % 12;
    return l / 100 - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
  };
  return [part(0), part(8), part(4)];
}
const written = (hsl: string) => `rgb(${rgb(hsl).map((v) => Math.round(v * 255)).join(", ")})`;
const luminance = (hsl: string): number => {
  const [r, g, b] = rgb(hsl).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

describe("the strip of light", () => {
  it("can be read as a button's colour at every place", () => {
    const contrast = (at: number) => {
      const light = luminance(lightAt(at));
      return wordsAt(at) === "#fff" ? 1.05 / (light + 0.05) : (light + 0.05) / 0.05;
    };
    expect(PLACES.filter((at) => contrast(at) < 4.5)).toEqual([]);
  });

  it("goes on without a jump, from white into the first red and round to it again", () => {
    const step = (a: number, b: number) => Math.max(...rgb(lightAt(a)).map((v, i) => Math.abs(v - rgb(lightAt(b))[i]!)));
    expect(Math.max(...PLACES.slice(1).map((at, i) => step(PLACES[i]!, at)))).toBeLessThan(0.05);
  });

  it("finds the place of a colour again", () => {
    for (const at of PLACES.filter((p) => p >= 0.1 && p < 1)) expect(Math.abs(placeOf(written(lightAt(at))) - at)).toBeLessThan(0.01);
    // Black, white and grey have no place of their own: they stand at its white end.
    expect(["rgb(0, 0, 0)", "rgb(255, 255, 255)", "rgb(128, 128, 130)"].map(placeOf)).toEqual([0, 0, 0]);
  });

  it("lights the room in the shop's own colour, and in that colour's light when it is too dark for one", () => {
    expect(lightOf("rgb(255, 61, 113)")).toBe("rgb(255, 61, 113)");
    const navy = lightOf("rgb(10, 24, 72)");
    expect(navy).not.toContain("rgb");
    expect(luminance(navy)).toBeGreaterThan(0.1);
    expect(Math.abs(placeOf(written(navy)) - placeOf("rgb(10, 24, 72)"))).toBeLessThan(0.01);
    expect(lightOf("rgb(0, 0, 0)")).toBe(lightAt(0));
  });

  it("goes round without ever stopping at white", () => {
    for (const from of [0, 0.1, 0.55, 1]) for (const by of [1 / 6, 0.5, 1]) {
      expect(roundFrom(from, by)).toBeGreaterThanOrEqual(0.1);
      expect(roundFrom(from, by)).toBeLessThanOrEqual(1);
    }
    expect(roundFrom(0.4, 1)).toBeCloseTo(0.4);
  });
});
