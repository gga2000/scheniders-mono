// The strip under the desk: every place on it is a light, every light has its
// place, and a button in that light can be read.

import { describe, expect, it } from "vitest";
import { contrast, lightAt, lightOf, placeOf, roundFrom, shadeIn, wayBetween, wordsAt, wordsIn } from "./light";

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

  it("writes white on every blue, black on the bright colours either side", () => {
    const at = (hue: number) => wordsAt(0.1 + (0.9 * hue) / 360);
    expect([214, 220, 230, 245, 260, 273].map(at)).toEqual(Array(6).fill("#fff"));
    expect([0, 60, 130, 190, 210, 280, 330].map(at)).toEqual(Array(7).fill("#000"));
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

  it("finds the shorter way from one colour to another", () => {
    for (const [from, to] of [[0.2, 0.5], [0.5, 0.2], [0.95, 0.15], [0.15, 0.95]] as const) {
      const by = wayBetween(from, to);
      expect(Math.abs(by)).toBeLessThanOrEqual(0.5);
      expect(roundFrom(from, by)).toBeCloseTo(to);
    }
    expect(wayBetween(0.4, 0.4)).toBeCloseTo(0);
  });
});

describe("the shop in another light", () => {
  const RED = "#ff5040";
  const NIGHT = "#120709";
  const CARD = "#211013";
  /** How bright a colour is, told by black beside it. */
  const bright = (colour: string) => contrast(colour, "#000000");

  it("can be read as small words on the night, the cards and a white page", () => {
    const least = (ink: string, grounds: string[]) => Math.min(...PLACES.flatMap((at) => grounds.map((ground) => contrast(wordsIn(written(lightAt(at)), ink, grounds), ground))));
    expect(least("#f8ebe6", [NIGHT, CARD])).toBeGreaterThanOrEqual(4.5);
    expect(least("#111111", ["#ffffff", "#f4f1ee"])).toBeGreaterThanOrEqual(4.5);
    // A light that reads as it is stays as it is.
    expect(wordsIn("rgb(0, 229, 31)", "#f8ebe6", [NIGHT, CARD])).toBe("rgb(0,229,31)");
  });

  it("draws the shades of the main colour in it, as bright as they were", () => {
    for (const at of PLACES.filter((_, i) => i % 25 === 0)) {
      const light = written(lightAt(at));
      const turned = [NIGHT, CARD, "#5a1d1f", "#e9babb"].map((shade) => ({ shade, colour: shadeIn(shade, RED, light) }));
      for (const { shade, colour } of turned) expect(Math.abs(bright(colour) / bright(shade) - 1)).toBeLessThan(0.05);
      // The strip's two ends are white and red again; in between every colour has one place.
      if (at > 0.12 && at < 0.98) expect(Math.abs(placeOf(turned[2].colour) - at)).toBeLessThan(0.02);
    }
  });

  it("leaves out the colour in a white light, and a colour of its own alone", () => {
    const grey = shadeIn(CARD, RED, "rgb(242, 242, 242)").match(/\d+/g);
    expect(new Set(grey).size).toBe(1);
    // A green or grey card in a red shop; any card in a black one.
    expect(shadeIn("#10211a", RED, "rgb(65, 77, 255)")).toBe("#10211a");
    expect(shadeIn("#181818", RED, "rgb(65, 77, 255)")).toBe("#181818");
    expect(shadeIn(CARD, "#111111", "rgb(65, 77, 255)")).toBe(CARD);
  });
});
