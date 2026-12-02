import { describe, expect, it } from "vitest";
import { activeSizeCharts, ageRangeOf, ageWord, fitsAge, giftWrapPrice, suggestSize, type SizeChart } from "./kids";

const shoes: SizeChart = {
  kind: "shoes",
  rows: [
    { age: 1, size: "21" },
    { age: 2, size: "23" },
    { age: 3, size: "25" },
    { age: 5, size: "28" },
    { age: 8, size: "32" },
  ],
};
const clothes: SizeChart = {
  kind: "clothes",
  rows: [
    { age: 2, size: "2-3" },
    { age: 4, size: "4-5" },
    { age: 6, size: "6-7" },
  ],
};

describe("age ranges", () => {
  it("reads the merchant's range and drops a broken one", () => {
    expect(ageRangeOf({ age_min_years: 2, age_max_years: 8 })).toEqual({ min: 2, max: 8 });
    expect(ageRangeOf({ age_min_years: "0", age_max_years: "12" })).toEqual({ min: 0, max: 12 });
    expect(ageRangeOf({ age_min_years: 8, age_max_years: 2 })).toBeNull();
    expect(ageRangeOf({ age_min_years: 2, age_max_years: null })).toBeNull();
    expect(ageRangeOf({ age_min_years: 1.5, age_max_years: 4 })).toBeNull();
    expect(ageRangeOf({})).toBeNull();
  });

  it("shows everything until an age is picked, then only what includes it", () => {
    expect(fitsAge(null, null)).toBe(true);
    expect(fitsAge({ min: 2, max: 5 }, null)).toBe(true);
    expect(fitsAge({ min: 2, max: 5 }, 2)).toBe(true);
    expect(fitsAge({ min: 2, max: 5 }, 5)).toBe(true);
    expect(fitsAge({ min: 2, max: 5 }, 6)).toBe(false);
    expect(fitsAge({ min: 2, max: 5 }, 1)).toBe(false);
    // No range, no claim: hidden once an age is picked.
    expect(fitsAge(null, 3)).toBe(false);
  });

  it("names ages the way people say them", () => {
    expect(ageWord(0, "ar")).toBe("أقل من سنة");
    expect(ageWord(2, "ar")).toBe("سنتين");
    expect(ageWord(5, "ar")).toBe("5 سنين");
    expect(ageWord(11, "ar")).toBe("11 سنة");
    expect(ageWord(1, "en")).toBe("1 year");
    expect(ageWord(4, "ku")).toBe("4 ساڵ");
  });
});

describe("size from age", () => {
  it("shows nothing until the merchant reviewed the charts", () => {
    expect(activeSizeCharts({ reviewed: false, charts: [shoes] })).toEqual([]);
    expect(activeSizeCharts(undefined)).toEqual([]);
    expect(activeSizeCharts({ reviewed: true, charts: [shoes] })).toHaveLength(1);
  });

  it("cleans and sorts the rows", () => {
    const [c] = activeSizeCharts({
      reviewed: true,
      charts: [{ kind: "shoes", rows: [{ age: 5, size: " 28 " }, { age: 1, size: "21" }, { age: 3, size: "" }, { age: 40, size: "40" }] }],
    });
    expect(c?.rows).toEqual([
      { age: 1, size: "21" },
      { age: 5, size: "28" },
    ]);
  });

  it("picks the chart that names the product's sizes, and the row for the age", () => {
    const charts = [shoes, clothes];
    expect(suggestSize(3, charts, ["21", "23", "25", "28"])).toEqual({ size: "25", kind: "shoes" });
    // Between rows: the row below.
    expect(suggestSize(4, charts, ["21", "23", "25", "28"])).toEqual({ size: "25", kind: "shoes" });
    expect(suggestSize(5, charts, ["2-3", "4-5", "6-7"])).toEqual({ size: "4-5", kind: "clothes" });
  });

  it("does not guess past the chart or offer a size the product is not sold in", () => {
    expect(suggestSize(12, [shoes], ["21", "32"])).toBeNull();
    expect(suggestSize(0, [shoes], ["21", "32"])).toBeNull();
    expect(suggestSize(3, [shoes], ["21", "23"])).toBeNull();
    expect(suggestSize(3, [shoes], ["S", "M"])).toBeNull();
    expect(suggestSize(null, [shoes], ["25"])).toBeNull();
  });
});

describe("gift wrap", () => {
  it("is off unless enabled with a sane price", () => {
    expect(giftWrapPrice(undefined)).toBeNull();
    expect(giftWrapPrice({ enabled: false, price_iqd: 2000 })).toBeNull();
    expect(giftWrapPrice({ enabled: true, price_iqd: 2000 })).toBe(2000);
    expect(giftWrapPrice({ enabled: true })).toBe(0);
    expect(giftWrapPrice({ enabled: true, price_iqd: -5 })).toBeNull();
    expect(giftWrapPrice({ enabled: true, price_iqd: 2.5 })).toBeNull();
  });
});
