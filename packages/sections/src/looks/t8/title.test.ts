import { describe, expect, it } from "vitest";
import { blockWidth } from "../t3/mist/letters";
import { CAIRO, MADA, RUBIK, titleLeading, titleType, titleWidth } from "./title";

const PLACE = { wide: "300", high: "900", leading: 1.2 };
/** What the CSS comes to, in px, where the letters are this large. */
const px = (css: string, em = 0) => Number(new Function(`return ${css.replace(/1em/g, String(em)).replace(/calc/g, "").replace(/\b(min|max)\(/g, "Math.$1(")}`)());
const size = (text: string, stretch: Parameters<typeof titleType>[2]) => px(titleType(text, PLACE, stretch));

describe("a title in a look's heavy letters", () => {
  it("is measured by the letters it is written in, not by the page's language", () => {
    // Rubik's Latin letters run a fifth wider than its Arabic ones.
    expect(size("Power", RUBIK)).toBeCloseTo(size("Power", [1.2, 1.2]), 3);
    expect(size("الكهرباء", RUBIK)).toBeCloseTo(size("الكهرباء", [1, 1]), 3);
  });

  it("a name with one Latin word in it is held to the wider ones", () => {
    expect(size("شاحن Anker", MADA)).toBeCloseTo(size("شاحن Anker", [1.03, 1.03]), 3);
  });

  it("keeps the dots of one line off the letters of the next", () => {
    // The dots of a last «ي» hang half a letter under the line.
    expect(titleLeading("علّي الصوت", 1.12)).toBeGreaterThanOrEqual(1.28);
    expect(titleLeading("راحت الكهرباء؟", 1.12)).toBe(1.12);
    // Nothing stands under the last word, and nothing under a name alone.
    expect(titleLeading("الصوت علي", 1.12)).toBe(1.12);
    expect(titleLeading("كهربائي", 1.12)).toBe(1.12);
    expect(titleLeading("Turn it up", 1.12)).toBe(1.12);
  });

  it.each(["علّي الصوت", "Turn it up", "دەنگ بەرز بکەوە", "صوت"])("«%s» gets a block as wide as the way it was broken, not as the page", (text) => {
    for (const [wide, high] of [[300, 90], [300, 400], [700, 420], [900, 60]]) {
      const place = { wide: String(wide), high: String(high), leading: 1.12 };
      const letters = px(titleType(text, place, CAIRO));
      const block = px(titleWidth(text, place, CAIRO), letters);
      const lines = [1, 2, 3].find((n) => blockWidth(text, n) * letters <= wide);
      expect(lines).toBeDefined();
      // Room for the letters at their heaviest, and too little for one line fewer.
      expect(block).toBeGreaterThanOrEqual(blockWidth(text, lines ?? 1) * letters);
      expect(block).toBeLessThanOrEqual(wide * 1.05);
    }
  });
});
