import { describe, expect, it } from "vitest";
import type { Product } from "../../../types";
import { SHORTEST, TALLEST, heightFor, suits, wheelFor, wheelSizes } from "./fit";

const bike = (name: string, ...sizes: string[]) =>
  ({ name, options: sizes.length > 0 ? [{ option_type: "size", values: sizes }] : [] }) as unknown as Pick<Product, "name" | "options">;

describe("the wheels a bike comes in", () => {
  it("reads them from the name, in either digits", () => {
    expect(wheelSizes(bike("بايسكل جبلي 26 أحمر"))).toEqual(["26"]);
    expect(wheelSizes(bike("بايسكل أطفال ٢٠"))).toEqual(["20"]);
    expect(wheelSizes(bike("بايسكل 27,5 أسود"))).toEqual(["27.5"]);
  });

  it("and from its sizes", () => {
    expect(wheelSizes(bike("بايسكل كهربائي", "27.5", "29"))).toEqual(["27.5", "29"]);
  });

  it("does not take gears, ages or weights for inches", () => {
    expect(wheelSizes(bike("بايسكل جبلي ٢٦ أحمر ٢١ سرعة"))).toEqual(["26"]);
    expect(wheelSizes(bike("بايسكل أطفال 12 سنة"))).toEqual([]);
    expect(wheelSizes(bike("بايسكل يتحمل 24 كيلو"))).toEqual([]);
  });

  it("says nothing about what is not a bike", () => {
    expect(wheelSizes(bike("خوذة 26"))).toEqual([]);
    expect(wheelSizes(bike("بايسكل بسلة"))).toEqual([]);
  });
});

describe("the wheel for a height", () => {
  it("names one for every height the wheel can be rolled to, and it suits it", () => {
    for (let cm = SHORTEST; cm <= TALLEST; cm++) expect(suits(wheelFor(cm), cm), `${cm} cm`).toBe(true);
  });

  it("starts where the shop's own bikes fit", () => {
    expect(suits("20", heightFor(["20"]) ?? 0)).toBe(true);
    expect(suits("29", heightFor(["29"]) ?? 0)).toBe(true);
    expect(heightFor([])).toBeNull();
  });
});
