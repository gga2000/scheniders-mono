import { describe, expect, it } from "vitest";
import { MADA, RUBIK, titleType } from "./title";

const PLACE = { wide: "300", high: "900", leading: 1.2 };
const size = (text: string, stretch: Parameters<typeof titleType>[2]) => Number(new Function(`return ${titleType(text, PLACE, stretch).replace(/calc/g, "").replace(/\b(min|max)\(/g, "Math.$1(")}`)());

describe("a title in a look's heavy letters", () => {
  it("is measured by the letters it is written in, not by the page's language", () => {
    // Rubik's Latin letters run a fifth wider than its Arabic ones.
    expect(size("Power", RUBIK)).toBeCloseTo(size("Power", [1.2, 1.2]), 3);
    expect(size("الكهرباء", RUBIK)).toBeCloseTo(size("الكهرباء", [1, 1]), 3);
  });

  it("a name with one Latin word in it is held to the wider ones", () => {
    expect(size("شاحن Anker", MADA)).toBeCloseTo(size("شاحن Anker", [1.03, 1.03]), 3);
  });
});
