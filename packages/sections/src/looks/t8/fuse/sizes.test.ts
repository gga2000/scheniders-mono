import { describe, expect, it } from "vitest";
import { sameSize, sizesIn } from "./sizes";

describe("the sizes in a battery's name", () => {
  it.each([
    ["باور بانك 20 ألف", [20_000]],
    ["Power bank 20,000 mAh", [20_000]],
    ["باور بانك ٢٠٠٠٠ شحن 22.5 واط", [20_000, 22.5]],
    ["Anker 20K", [20_000]],
    ["محطة طاقة 500 واط", [500]],
    ["5 kWh", [5]],
    ["إنفرتر وبطارية", []],
  ])("«%s»", (name, sizes) => expect(sizesIn(name)).toEqual(sizes));

  it("are the same whichever way they are written", () => {
    expect(sameSize("باور بانك انكر 20000 ملي امبير", "باور بانك 20 ألف")).toBe(true);
    expect(sameSize("باور بانك 10000", "باور بانك 20 ألف")).toBe(false);
  });

  it("a name that states none is like no product", () => {
    expect(sameSize("إنفرتر 1000 واط", "إنفرتر وبطارية")).toBe(false);
  });
});
