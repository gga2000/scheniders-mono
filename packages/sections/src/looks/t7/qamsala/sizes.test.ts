import { describe, expect, it } from "vitest";
import type { Product } from "../../../types";
import { plainSize, sizeFor, sizesOf, weightFor } from "./sizes";

const TABLE = [
  { size: "L", up_to_kg: 82 },
  { size: "M", up_to_kg: 72 },
  { size: "2XL", up_to_kg: 108 },
  { size: "XL", up_to_kg: 94 },
];

const shirt = (...sizes: [label: string, left: number][]) =>
  ({ options: [{ name: "القياس", option_type: "size", values: sizes.map(([s]) => s) }], variant_summary: sizes.map(([s, available]) => ({ option_values: { القياس: s }, available, image_url: null })) }) as unknown as Product;

describe("from a weight to a size", () => {
  it("reads the merchant's table in any order", () => {
    expect([50, 72, 73, 94, 95].map((kg) => sizeFor(kg, TABLE))).toEqual(["M", "M", "L", "XL", "2XL"]);
  });

  it("whoever is over the table wears its largest", () => {
    expect(sizeFor(130, TABLE)).toBe("2XL");
  });

  it("a size leads back to a weight that wears it", () => {
    for (const { size } of TABLE) expect(sizeFor(weightFor(size, TABLE) ?? 0, TABLE)).toBe(size);
    expect(weightFor("44", TABLE)).toBeNull();
  });
});

describe("a product's sizes", () => {
  it("are found however the shop writes them", () => {
    expect(["XXL", "2xl", "2 X L", "لارج", "ميديم", "xl", "سمول"].map(plainSize)).toEqual(["2XL", "2XL", "2XL", "L", "M", "XL", "S"]);
    expect(sizesOf(shirt(["لارج", 2], ["XXL", 1]), TABLE)).toEqual([
      { size: "L", available: true },
      { size: "2XL", available: true },
    ]);
  });

  it("say which are sold out", () => {
    expect(sizesOf(shirt(["M", 0], ["L", 4]), TABLE)).toEqual([
      { size: "L", available: true },
      { size: "M", available: false },
    ]);
  });

  it("a belt or a shoe is in none", () => {
    expect(sizesOf(shirt(["42", 3], ["43", 3]), TABLE)).toEqual([]);
    expect(sizesOf({} as Product, TABLE)).toEqual([]);
  });
});
