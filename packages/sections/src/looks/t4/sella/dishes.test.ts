import { describe, expect, it } from "vitest";
import { ingredientsOf, isCookable } from "./dishes";
import type { ListItem } from "./match-list";

const item = (id: string, name: string, over: Partial<ListItem> = {}): ListItem => ({
  id,
  name,
  words: name,
  price: 1000,
  compareAt: null,
  image: null,
  href: `/products/${id}`,
  left: 5,
  byVariant: false,
  ...over,
});

const SHOP = [item("lentils", "عدس أحمر 1 كغم"), item("lemon", "ليمون 500 غم"), item("oil", "زيت عباد الشمس 1 لتر", { left: 0 })];
const SOUP = { ar: "عدس، ليمون، زيت، كمون", en: "Lentils, Lemon, Oil, Cumin" };

describe("a dish's ingredients", () => {
  it("finds each in the shop and keeps what it does not have", () => {
    const found = ingredientsOf(SOUP, SOUP.ar, SHOP);
    expect(found.map((f) => [f.word, f.item?.id ?? null])).toEqual([
      ["عدس", "lentils"],
      ["ليمون", "lemon"],
      ["زيت", "oil"],
      ["كمون", null],
    ]);
  });
  it("finds Arabic products from an English page", () => {
    const found = ingredientsOf(SOUP, SOUP.en, SHOP);
    expect(found[0]).toMatchObject({ word: "Lentils", item: { id: "lentils" } });
  });
  it("shows a dish only when the shop sells at least two of its things", () => {
    expect(isCookable(ingredientsOf(SOUP, SOUP.ar, SHOP), null)).toBe(true);
    expect(isCookable(ingredientsOf(SOUP, SOUP.ar, SHOP.slice(0, 1)), null)).toBe(false);
  });
  it("hides a dish the shop has less than half of", () => {
    const long = { ar: "عدس، ليمون، كمون، ملح، فلفل" };
    expect(isCookable(ingredientsOf(long, long.ar, SHOP), null)).toBe(false);
  });
  it("shows a product only the dishes that use it", () => {
    const soup = ingredientsOf(SOUP, SOUP.ar, SHOP);
    expect(isCookable(soup, "lemon")).toBe(true);
    expect(isCookable(soup, "milk")).toBe(false);
  });
});
