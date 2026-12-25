import { describe, expect, it } from "vitest";
import { blockWidth } from "../t3/mist/letters";
import { largestType } from "./type-size";

/** What the CSS comes to in a place this wide and high, in px. */
function sizeIn(text: string, wide: number, high: number): number {
  const css = largestType(text, { wide: String(wide), high: String(high), leading: 1.2, stretch: 1 });
  const sum = css.replace(/calc/g, "").replace(/\b(min|max)\(/g, "Math.$1(");
  return Number(new Function(`return ${sum}`)());
}

/** Lines the words need at a size, in a place this wide. */
const linesAt = (text: string, size: number, wide: number) =>
  [1, 2, 3, 4].find((n) => blockWidth(text, n) * size <= wide + 0.5) ?? Infinity;

const HEADINGS = ["الشارع إلك", "شەقام هی تۆیە", "Own the street", "The street is yours", "هوا", "بايسكلات وسكوترات لكل البيت"];
const PLACES = [
  [317, 199],
  [343, 205],
  [280, 150],
  [676, 400],
  [660, 330],
] as const;

describe("the largest type a place can hold", () => {
  it.each(HEADINGS)("keeps «%s» inside every window", (text) => {
    for (const [wide, high] of PLACES) {
      const size = sizeIn(text, wide, high);
      expect(size).toBeGreaterThan(12);
      expect(linesAt(text, size, wide) * size * 1.2).toBeLessThanOrEqual(high + 0.5);
    }
  });

  it("breaks the words over two lines where that lets them be larger", () => {
    const oneLine = 317 / blockWidth("الشارع إلك", 1);
    expect(sizeIn("الشارع إلك", 317, 199)).toBeGreaterThan(oneLine * 1.2);
    expect(sizeIn("الشارع إلك", 1200, 60)).toBeCloseTo(50, 0);
  });

  it("gives letters that run wide a smaller size", () => {
    const at = (stretch: number) => largestType("هوا", { wide: "300", high: "900", leading: 1.2, stretch });
    expect(at(1.2)).not.toBe(at(1));
  });
});
