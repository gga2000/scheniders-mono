import { describe, expect, it } from "vitest";
import type { Product } from "../../../types";
import { lengthsIn, lengthsOf } from "./lengths";
import { headAt } from "./row-height";

const TABLE = [
  { size: "56", height_from: 163, height_to: 168, length_cm: 142 },
  { size: "52", height_from: 150, height_to: 157, length_cm: 132 },
  { size: "54", height_from: 157, height_to: 163, length_cm: 137 },
];

/** An abaya in these sizes, the ones named in `gone` sold out. */
const abaya = (sizes: string[], gone: string[] = []) =>
  ({
    id: "p",
    options: [{ name: "المقاس", type: "size", values: sizes }],
    variants: sizes.map((size) => ({ id: size, option_values: { المقاس: size }, stock_quantity: gone.includes(size) ? 0 : 3, reserved_quantity: 0, status: "active" })),
  }) as unknown as Product;

describe("lengthsOf", () => {
  it("stands the shortest first and the tallest at full height", () => {
    const row = lengthsOf(TABLE);
    expect(row.map((l) => l.size)).toEqual(["52", "54", "56"]);
    expect(row.at(-1)?.scale).toBe(1);
    expect(row[0].scale).toBeLessThan(row[1].scale);
  });

  it("gives every length a woman of her own, up to seven", () => {
    for (let n = 1; n <= 7; n++) {
      const row = lengthsOf(Array.from({ length: n }, (_, i) => ({ size: String(50 + i), length_cm: 130 + i })));
      expect(new Set(row.map((l) => l.woman)).size).toBe(n);
    }
  });

  it("reads her height from the length when the shop left it out", () => {
    const [short, tall] = lengthsOf([
      { size: "52", length_cm: 132 },
      { size: "60", length_cm: 152 },
    ]);
    expect(short.tall).toEqual([151, 171]);
    expect(tall.tall).toEqual([171, 176]);
  });

  it("keeps the shop's order and says no height when there is nothing to tell it by", () => {
    const row = lengthsOf([
      { size: "L", length_cm: 0 },
      { size: "S", length_cm: 0 },
    ]);
    expect(row.map((l) => [l.size, l.tall])).toEqual([
      ["L", null],
      ["S", null],
    ]);
  });
});

describe("lengthsIn", () => {
  const row = lengthsOf(TABLE);

  it("finds a size in any spelling, and whether it is there now", () => {
    expect(lengthsIn(abaya(["قياس ٥٢", "56"], ["56"]), row)).toEqual([
      { at: 0, available: true },
      { at: 2, available: false },
    ]);
  });

  it("finds nothing in a product sold by letters", () => {
    expect(lengthsIn(abaya(["S", "M"]), row)).toEqual([]);
  });
});

describe("headAt", () => {
  it("rests on each head, and between two passes from one to the other", () => {
    const scales = [0.8, 1];
    expect(headAt(1, scales)).toBeGreaterThan(headAt(0, scales));
    expect(headAt(0.5, scales)).toBeCloseTo((headAt(0, scales) + headAt(1, scales)) / 2);
  });
});
