import { describe, expect, it } from "vitest";
import { cardName, plainName, shownName } from "./product-name";

describe("cardName", () => {
  it("prefers the short public name", () => {
    expect(cardName({ name: "عطر برسيفيرون الفاخر من باريس كورنر للرجال", display_name: "برسيفيرون" })).toBe("برسيفيرون");
  });
  it("falls back to the full name when the short one is empty or missing", () => {
    expect(cardName({ name: "ايبسكو", display_name: null })).toBe("ايبسكو");
    expect(cardName({ name: "ايبسكو", display_name: "  " })).toBe("ايبسكو");
    expect(cardName({ name: "ايبسكو" })).toBe("ايبسكو");
  });
});

describe("shownName", () => {
  const MARK = "\u200e";
  it("holds a plus to the word before it", () => {
    expect(shownName("كفر Samsung S25+")).toBe(`كفر Samsung S25+${MARK}`);
    expect(shownName("كفر S25+ أسود")).toBe(`كفر S25+${MARK} أسود`);
    expect(cardName({ name: "x", display_name: "كفر S25+" })).toBe(`كفر S25+${MARK}`);
  });
  it("leaves every other name as it is", () => {
    for (const name of ["عطر برسيفيرون", "شامبو + بلسم", "2+1 مجانا", "USB-C"]) expect(shownName(name)).toBe(name);
  });
  it("marks a name once, and gives the merchant's own back", () => {
    const shown = shownName("كفر Samsung S25+");
    expect(shownName(shown)).toBe(shown);
    expect(plainName(shown)).toBe("كفر Samsung S25+");
  });
});
