import { describe, expect, it } from "vitest";
import type { Product } from "../../types";
import { findFor } from "./find";

const shop = (...names: string[]) => ({
  products: names.map((name) => ({ id: name, slug: name, name, price: 10_000, image_url: `/${name}.jpg`, stock_quantity: 5, reserved_quantity: 0 }) as unknown as Product),
});
const names = (found: { products: Product[] }) => found.products.map((p) => p.name);

describe("finding the products a section speaks about", () => {
  const TEA = { ids: [], words: ["اخضر", "بابونج", "نعناع"], limit: 4 };

  it("takes the merchant's own picks, in their order, whatever they are called", () => {
    const found = findFor(shop("عسل", "چاي أخضر", "بابونج"), { ...TEA, ids: ["بابونج", "عسل"] });
    expect(names(found).slice(0, 2)).toEqual(["بابونج", "عسل"]);
    expect(found.sure).toBe(true);
  });

  it("reads names the way shops write them, with or without hamza", () => {
    const found = findFor(shop("عسل", "چاي أخضر", "بابونج مجفف"), TEA);
    expect(names(found)).toEqual(["چاي أخضر", "بابونج مجفف"]);
    expect(found.sure).toBe(true);
  });

  it("one match is an accident: the shop's first products are shown and nothing is claimed", () => {
    const found = findFor(shop("عسل", "چاي أخضر", "كوب"), TEA);
    expect(names(found)).toEqual(["عسل", "چاي أخضر", "كوب"]);
    expect(found.sure).toBe(false);
  });

  it("unless one is enough for the section", () => {
    expect(names(findFor(shop("عسل", "بابونج"), { ...TEA, least: 1 }))).toEqual(["بابونج"]);
  });

  it("leaves out what only borrows the word", () => {
    const PLANTS = { ids: [], words: ["ريحان", "ياسمين"], limit: 4, least: 1, not: ["صابون"], notFirst: ["سندانة", "تربة"] };
    const found = findFor(shop("صابون ياسمين", "سندانة ريحان", "ريحان بسندانة فخار"), PLANTS);
    expect(names(found)).toEqual(["ريحان بسندانة فخار"]);
    expect(found.sure).toBe(true);
  });

  it("an empty shop has nothing, and says so", () => {
    expect(findFor(shop(), TEA)).toEqual({ products: [], sure: false });
  });
});
