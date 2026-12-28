import { describe, expect, it } from "vitest";
import { lineWidths, nameWidth, wordsOf, wordWidth } from "./name-width";

describe("a name's width", () => {
  it("counts wide letters as wide and narrow ones as narrow", () => {
    expect(nameWidth("سسسس")).toBeGreaterThan(nameWidth("دددد"));
    expect(nameWidth("اااا")).toBeLessThan(nameWidth("دددد"));
    expect(nameWidth("MWMW")).toBeGreaterThan(nameWidth("nnnn"));
    expect(nameWidth("iiii")).toBeLessThan(nameWidth("nnnn"));
    expect(nameWidth("يييي")).toBe(nameWidth("دددد"));
  });
  it("is close to what a heavy Arabic face measures", () => {
    // Estedad 900 in the browser: 4.86, 4.92 and 10.47 ems.
    expect(nameWidth("أقلام وألوان")).toBeCloseTo(4.86, 0);
    expect(nameWidth("إكسسوارات")).toBeCloseTo(4.92, 0);
    expect(Math.abs(nameWidth("دفاتر ومذكرات سنة 2027") - 10.47)).toBeLessThan(1.1);
  });
  it("is never nothing", () => {
    expect(nameWidth("")).toBe(1);
  });
});

describe("one word's width", () => {
  // What the browser measures, as a share of each face's own weight (see the note by WIDTHS).
  const MEASURED: [string, number][] = [
    ["إكسسوارات", 5.0],
    ["المستلزمات", 4.95],
    ["سيارتك؟", 3.6],
    ["موجودين", 3.85],
    ["والساعات", 4.05],
    ["الثلاجات", 3.42],
    ["ئۆتۆمبێلت", 4.13],
    ["هەڵسەنگاندن", 5.74],
    ["شایستەیە", 4.09],
    ["Accessories", 5.52],
    ["Products", 4.19],
    ["delivery", 3.75],
  ];
  it.each(MEASURED)("is within a tenth of what a heavy face measures: %s", (word, ems) => {
    expect(Math.abs(wordWidth(word) / ems - 1)).toBeLessThan(0.1);
  });
  it("counts a letter by the form it takes", () => {
    // The same letter at the end of a word has its tail.
    expect(wordWidth("بيت")).toBeLessThan(3 * wordWidth("ت"));
    expect(wordWidth("لل")).toBeLessThan(2 * wordWidth("ل"));
  });
  it("is never nothing", () => {
    expect(wordWidth("")).toBeGreaterThan(0);
  });
});

describe("the words a line can break between", () => {
  it("takes two that a no-break space holds as one, and as wide as both", () => {
    expect(wordsOf(" شاشة  27\u00a0انش ")).toEqual(["شاشة", "27\u00a0انش"]);
    expect(wordWidth("27\u00a0انش")).toBeCloseTo(wordWidth("27") + wordWidth("انش") + 0.24, 2);
    expect(nameWidth("27\u00a0انش")).toBe(nameWidth("27 انش"));
  });
});

describe("a title on one line, two, or more", () => {
  it("is as wide as its words and the room between them", () => {
    const [one] = lineWidths("الليل إلك", 1);
    expect(one).toBeCloseTo(wordWidth("الليل") + wordWidth("إلك") + 0.24, 2);
  });
  it("takes the most even break its words allow", () => {
    const words = ["The", "night", "is", "yours"].map(wordWidth);
    const [, two, three, four, five] = lineWidths("The night is yours", 5);
    expect(two).toBeCloseTo(Math.max(words[0] + words[1], words[2] + words[3]) + 0.24, 2);
    expect(three).toBeCloseTo(Math.min(Math.max(words[0] + words[1] + 0.24, words[3]), Math.max(words[1] + words[2] + 0.24, words[3])), 2);
    expect(four).toBeCloseTo(Math.max(...words), 2);
    // No more lines than words.
    expect(five).toBe(four);
  });
  it("never gets wider with one line more", () => {
    const widths = lineWidths("إكسسوارات الكمبيوتر وكل شي يحتاجه مكتبك", 6);
    expect([...widths].sort((a, b) => b - a)).toEqual(widths);
  });
  it("is never nothing", () => {
    expect(Math.min(...lineWidths("", 3))).toBeGreaterThan(0);
  });
});
