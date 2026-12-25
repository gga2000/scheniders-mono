import { describe, expect, it } from "vitest";
import type { Product } from "../types";
import { filterProductsByQuery } from "../search_results_grid.client";
import { findEntries, markMatches, searchEntries } from "./live-search";

const product = (id: string, name: string, stock: number, extra: Partial<Product> = {}): Product => ({
  id,
  name,
  price: 36_750,
  stock_quantity: stock,
  reserved_quantity: 0,
  is_archived: false,
  ...extra,
});
const products = [
  product("a", "عطر الأكثر مبيعاً", 0),
  product("b", "خير فيوجن", 4, { slug: "fusion", compare_at_price: 45_000 }),
  product("c", "عطر برسيفيرون", 2, { compare_at_price: 30_000, description: "أخف من الأكثر مبيعاً" }),
  product("d", "Perseveron Intense 100ml", 3, { display_name: "برسيفيرون ليلي", brand: "Paris Corner" }),
];
const entries = searchEntries(products, "ar");

describe("findEntries", () => {
  it.each(["عطر", "الاكثر", "فيوجن", "برسيفيرون", "corner", "zzz"])("answers «%s» as the results page does", (query) => {
    expect(findEntries(entries, query).map((e) => e.id)).toEqual(
      filterProductsByQuery(products, query).map((p) => p.id),
    );
  });

  it("puts a name that holds the words first, sold out or not, then a mention", () => {
    expect(findEntries(entries, "الأكثر").map((e) => e.id)).toEqual(["a", "c"]);
    expect(findEntries(entries, "عطر").map((e) => e.id)).toEqual(["c", "a"]);
  });

  it("knows a product by its short name, its full name and its brand", () => {
    for (const query of ["ليلي", "intense", "paris corner"]) {
      expect(findEntries(entries, query).map((e) => e.id)).toEqual(["d"]);
    }
  });

  it("finds nothing for an empty box", () => {
    expect(findEntries(entries, "  ")).toEqual([]);
  });

  it("links by slug and shows only a higher price as the old one", () => {
    expect(entries.find((e) => e.id === "b")).toMatchObject({ href: "/products/fusion", was: 45_000 });
    expect(entries.find((e) => e.id === "c")).toMatchObject({ href: "/products/c", was: null });
  });
});

describe("markMatches", () => {
  const marked = (name: string, query: string) => markMatches(name, query).filter((p) => p.hit).map((p) => p.text);
  it("marks the typed letters where the name spells them another way", () => {
    expect(marked("خير فيوجن", "في")).toEqual(["في"]);
    expect(marked("عطر الأكثر", "الاكثر")).toEqual(["الأكثر"]);
    expect(marked("مُسك أبيض", "مسك")).toEqual(["مُسك"]);
  });
  it("marks the right letters after an emoji", () => {
    expect(marked("🌹 عطر الورد", "الورد")).toEqual(["الورد"]);
  });
  it("keeps the whole name, marked or not", () => {
    for (const q of ["ع", "zz", ""]) {
      expect(markMatches("عطر الورد 100", q).map((p) => p.text).join("")).toBe("عطر الورد 100");
    }
  });
});
