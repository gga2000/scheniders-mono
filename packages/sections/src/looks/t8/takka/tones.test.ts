import { describe, expect, it } from "vitest";
import { TONES } from "./tone-names";
import { LIGHTS, groundOf } from "./tones";

const hex = (c: string) => [1, 3, 5].map((i) => Number.parseInt(c.slice(i, i + 2), 16));
const luminance = (c: string) => {
  const [r, g, b] = hex(c).map((v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

describe("the light a cover brings", () => {
  it.each(TONES)("%s: a grey photo comes out in its two colours", (tone) => {
    const { deep, light } = LIGHTS[tone];
    const under = groundOf(LIGHTS[tone]).match(/\d+/g)?.map(Number) ?? [];
    // White on the ground, with the deep colour laid over it as light.
    const white = hex(deep).map((d, i) => Math.round(255 - ((255 - under[i]) * (255 - d)) / 255));
    white.forEach((c, i) => expect(Math.abs(c - hex(light)[i])).toBeLessThanOrEqual(1));
  });

  it.each(TONES)("%s: its words can be read on every ground", (tone) => {
    const { ground, alt, light, ink, danger } = LIGHTS[tone];
    for (const place of [ground, alt, light]) expect(contrast(ink, place)).toBeGreaterThan(5.5);
    expect(contrast(danger, ground)).toBeGreaterThan(4.5);
  });
});
