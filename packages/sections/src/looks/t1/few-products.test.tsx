// The outfit was drawn around a full shop. Most shops start with two or three
// products and ordinary photos: these are the rules that keep it full then,
// and right once the shop has grown.

import { describe, expect, it } from "vitest";
import type { Category, Product } from "../../types";
import { resolveStrips, stripPicks } from "./outfit/pieces";
import { pastEnds } from "./outfit/ring";

const product = (id: string, over: Partial<Product> = {}) =>
  ({ id, slug: id, name: id, price: 10_000, image_url: `/${id}.jpg`, stock_quantity: 5, reserved_quantity: 0, ...over }) as unknown as Product;
const products = (n: number) => Array.from({ length: n }, (_, i) => product(`p${i + 1}`, { display_order: i }));
const category = (id: string, name: string) => ({ id, slug: id, name }) as unknown as Category;

const EMPTY = [{}, {}, {}];

describe("the outfit's strips", () => {
  const strips = (list: Product[], categories: Category[] = [], membership?: Record<string, string[]>, first?: Product, choices: { category_slug?: string }[] = EMPTY) =>
    resolveStrips(choices, { products: list, categories, membership, first }).map((s) => s.map((p) => p.id));

  it("a page that holds only shirts reads the first trousers and shoes too", () => {
    const categories = [category("tops", "قمصان"), category("pants", "بناطيل"), category("shoes", "أحذية"), category("gifts", "هدايا")];
    const many = (name: string, n: number) => Array.from({ length: n }, (_, i) => `${name}${i}`);
    const category_product_ids = { tops: many("top", 40), pants: many("pant", 12), shoes: many("shoe", 2), gifts: many("gift", 9) };
    const shelves = { categories, category_product_ids };
    expect(stripPicks({ strips: EMPTY }, null, shelves)).toEqual([...many("top", 10), ...many("pant", 10), ...many("shoe", 2)]);
    // A strip the merchant points at a category reads that one, and the others share out what the page holds.
    expect(stripPicks({ strips: [{}, { category_slug: "gifts" }, {}] }, null, shelves)).toEqual(many("gift", 9));
    expect(stripPicks({ strips: "broken" }, null, shelves)).toEqual([]);
    expect(stripPicks({ strips: EMPTY }, null)).toEqual([]);
  });

  it("up to three products stand together, one in each strip", () => {
    expect(strips([])).toEqual([]);
    expect(strips(products(1))).toEqual([["p1"]]);
    expect(strips(products(3))).toEqual([["p1"], ["p2"], ["p3"]]);
  });

  it("with more, no strip is left with a single piece", () => {
    expect(strips(products(4))).toEqual([["p1", "p2"], ["p3", "p4"]]);
    expect(strips(products(5))).toEqual([["p1", "p2", "p3"], ["p4", "p5"]]);
    expect(strips(products(7)).map((s) => s.length)).toEqual([3, 2, 2]);
  });

  const wardrobe = [category("abaya", "عبايات"), category("bottoms", "بناطيل"), category("tops", "قمصان وبلوزات"), category("shoes", "أحذية")];
  const held = { abaya: ["p1", "p2"], bottoms: ["p3", "p4"], tops: ["p5", "p6"] };

  it("tops stand over bottoms when the shop has both, whatever its order", () => {
    expect(strips(products(6), wardrobe, held)).toEqual([["p5", "p6"], ["p3", "p4"]]);
    expect(strips(products(8), wardrobe, { ...held, shoes: ["p7", "p8"] })).toEqual([["p5", "p6"], ["p3", "p4"], ["p7", "p8"]]);
  });

  it("a category with one piece has nothing to swipe, so it takes no strip", () => {
    expect(strips(products(7), wardrobe, { ...held, shoes: ["p7"] })).toEqual([["p5", "p6"], ["p3", "p4"]]);
    expect(strips(products(4), wardrobe, { tops: ["p3"], bottoms: ["p1"] })).toEqual([["p1", "p2"], ["p3", "p4"]]);
    expect(strips(products(2), wardrobe, { tops: ["p2"], bottoms: ["p1"] })).toEqual([["p2"], ["p1"]]);
  });

  it("one category that fits two kinds of piece is not shown twice", () => {
    expect(strips(products(4), [category("all", "قمصان وبناطيل")], { all: ["p1", "p2", "p3", "p4"] })).toEqual([["p1", "p2"], ["p3", "p4"]]);
  });

  it("keeps the strips the merchant chose", () => {
    const chosen = [{ category_slug: "shoes" }, {}, {}];
    expect(strips(products(5), wardrobe, { shoes: ["p5"] }, undefined, chosen)).toEqual([["p5"], ["p1", "p2"], ["p3", "p4"]]);
  });

  it("the product being viewed leads its strip, and the others stay where they were", () => {
    const list = products(6);
    expect(strips(list, [], undefined, list[3])).toEqual([["p1", "p2"], ["p4", "p3"], ["p5", "p6"]]);
  });

  it("leaves out what cannot be bought or seen", () => {
    expect(strips([product("a"), product("sold", { stock_quantity: 0 }), product("bare", { image_url: null }), product("b")])).toEqual([["a"], ["b"]]);
  });
});

describe("past the ends of a strip", () => {
  const seen = (n: number) => {
    const { before, after } = pastEnds(products(n).map((p) => p.id));
    return [before, after].map((end) => end.map(({ at, piece }) => `${at}:${piece}`).join(" "));
  };

  it("stand the pieces from the other end, so it runs in a ring", () => {
    expect(seen(4)).toEqual(["2:p3 3:p4", "0:p1 1:p2"]);
    expect(seen(2)).toEqual(["0:p1 1:p2", "0:p1 1:p2"]);
  });

  it("stands nothing where there is nothing to pull", () => {
    expect(seen(1)).toEqual(["", ""]);
  });
});
