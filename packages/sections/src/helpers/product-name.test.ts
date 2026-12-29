import { describe, expect, it } from "vitest";
import { cardName, keepUnits } from "./product-name";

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

describe("keepUnits", () => {
  const held = (name: string) => keepUnits(name).replace(/\u00a0/g, "_");
  it.each([
    ["شاشة 27 انش 165 هرتز", "شاشة 27_انش 165_هرتز"],
    ["باور بانك 10000 ملي أمبير", "باور بانك 10000_ملي_أمبير"],
    ["كيبل 3 في 1 للموبايل", "كيبل 3_في_1 للموبايل"],
    ["ثلاجة ٢٧ قدم", "ثلاجة ٢٧_قدم"],
    ["جلشۆر 9 کیلۆ", "جلشۆر 9_کیلۆ"],
    ["تەلەفزیۆن 55 ئینچ", "تەلەفزیۆن 55_ئینچ"],
    ["SSD 256 GB", "SSD 256_GB"],
    ["منفاخ 3.5 لتر", "منفاخ 3.5_لتر"],
  ])("keeps a number with the word it counts: %s", (name, kept) => {
    expect(held(name)).toBe(kept);
  });
  it.each(["بلايستيشن 5 سليم", "ايفون 15 برو", "سامسونج A55 ذاكرة 256", "2 محمصة", "500g", ""])("leaves a model number and everything else alone: %s", (name) => {
    expect(keepUnits(name)).toBe(name);
  });
});
