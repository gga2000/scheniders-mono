import { describe, expect, it } from "vitest";
import type { Product } from "../../../types";
import { FEWEST, MOST, agesOf, heightOf, sizeFor, sizesOf, spansIn } from "./kid-size";

const TABLE = [
  { size: "0-1", up_to_cm: 76 },
  { size: "1-2", up_to_cm: 90 },
  { size: "3-4", up_to_cm: 104 },
  { size: "5-6", up_to_cm: 116 },
];

const set = (...sizes: string[]) =>
  ({ options: [{ name: "المقاس", option_type: "size", values: sizes }], variant_summary: sizes.map((s) => ({ option_values: { المقاس: s }, available: 1, image_url: null })) }) as unknown as Product;
const rows = (...sizes: string[]) => sizesOf(set(...sizes), TABLE).map((s) => s.size);

describe("a child measured by hand", () => {
  it("in half spans, never past the wall", () => {
    expect([100, 104, 96, 111].map(spansIn)).toEqual([5, 5, 5, 5.5]);
    expect(spansIn(10)).toBe(FEWEST);
    expect(spansIn(300)).toBe(MOST);
  });

  it("gets the size that is worn up to that height", () => {
    expect([60, 76, 77, 104, 105, 170].map((cm) => sizeFor(cm, TABLE))).toEqual(["0-1", "0-1", "1-2", "3-4", "5-6", "5-6"]);
  });
});

describe("sizes as shops write them", () => {
  it("by years, in words, in months and in Arabic digits", () => {
    expect(agesOf("3-4")).toEqual([3, 4]);
    expect(agesOf("٣-٤ سنوات")).toEqual([3, 4]);
    expect(agesOf("عمر 5")).toEqual([5, 5]);
    expect(agesOf("سنتين")).toEqual([2, 2]);
    expect(agesOf("6-9M")).toEqual([0.5, 0.75]);
  });

  it("by height", () => {
    expect(heightOf("104")).toBe(104);
    expect(heightOf("110 سم")).toBe(110);
    expect(heightOf("36")).toBeNull();
  });

  it("a letter or a shoe is no age", () => {
    expect(["M", "XL", "36", "كبير"].map(agesOf)).toEqual([null, null, null, null]);
  });

  it("each finds its row of the table", () => {
    expect(rows("3-4")).toEqual(["3-4"]);
    expect(rows("سنة", "98", "5 سنوات")).toEqual(["0-1", "1-2", "3-4", "5-6"]);
    expect(rows("6-9M")).toEqual(["0-1"]);
    expect(rows("110")).toEqual(["5-6"]);
    expect(rows("M", "36")).toEqual([]);
  });
});
