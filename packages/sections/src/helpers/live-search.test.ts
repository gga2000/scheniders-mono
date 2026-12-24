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
  product("c", "عطر برسيفيرون", 2, { compare_at_price: 30_000 }),
];
const entries = searchEntries(products, "ar");

describe("findEntries", () => {
  it.each(["عطر", "الاكثر", "فيوجن", "zzz"])("answers «%s» as the results page does", (query) => {
    expect(findEntries(entries, query).map((e) => e.id)).toEqual(
      filterProductsByQuery(products, query).map((p) => p.id),
    );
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
  it("keeps the whole name, marked or not", () => {
    for (const q of ["ع", "zz", ""]) {
      expect(markMatches("عطر الورد 100", q).map((p) => p.text).join("")).toBe("عطر الورد 100");
    }
  });
});
