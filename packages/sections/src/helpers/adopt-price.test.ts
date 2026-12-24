import { describe, expect, it } from "vitest";
import { resolveTierPrice } from "@scheniders/shared";
import { adoptUnitPrice, type PriceLadder } from "./adopt-price";

const TIERS = [
  { min_quantity: 2, price: 9000 },
  { min_quantity: 3, price: 8000 },
];
const at = (l: PriceLadder, q: number) => resolveTierPrice(l.tiers, q, l.base);

describe("adoptUnitPrice", () => {
  it.each([
    ["the base price, below every break", 1, 12000],
    ["a break that went up", 3, 8500],
    ["a break that went down", 3, 7000],
    ["a break the merchant removed", 3, 10000],
    ["a base and break that both went up", 2, 15000],
  ])("makes the server's price win for %s", (_label, quantity, price) => {
    expect(at(adoptUnitPrice({ base: 10000, tiers: TIERS }, quantity, price), quantity)).toBe(price);
  });

  it("leaves the other breaks as they were", () => {
    const next = adoptUnitPrice({ base: 10000, tiers: TIERS }, 3, 8500);
    expect([at(next, 1), at(next, 2)]).toEqual([10000, 9000]);
  });

  it("corrects the base where there are no breaks", () => {
    expect(adoptUnitPrice({ base: 10000, tiers: undefined }, 4, 11000)).toEqual({ base: 11000, tiers: undefined });
  });
});
