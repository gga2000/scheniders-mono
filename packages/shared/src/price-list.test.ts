import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  groupPriceList,
  isPriceListPath,
  PRICE_LIST_LOOKS,
  priceListCodeFromCookie,
  priceListCookieValue,
  priceListEntry,
  priceListPath,
  priceListPictures,
  type PriceListProduct,
} from "./price-list";

const product = (over: Partial<PriceListProduct> = {}): PriceListProduct => ({
  id: "p1", name: "إنفوي", price: 29750, size_ml: 100, brand: "Paris Corner", category: "رجالية", soldOut: false, variants: [], ...over,
});
const store = { product_id: "p1", price_iqd: null, min_pieces: null };

describe("priceListEntry", () => {
  it("shows the store's price, and the old one only while it is higher", () => {
    expect(priceListEntry(product({ compare_at_price: 34750 }), store, "ar")).toMatchObject({ price: 29750, was: 34750, from: false, detail: "100 مل" });
    expect(priceListEntry(product({ compare_at_price: 29750 }), store, "ar").was).toBeNull();
  });

  it("starts from the cheapest size and says so", () => {
    const sizes = product({ size_ml: null, variants: [{ name: "L", price: 20000 }, { name: "S", price: 18000 }] });
    expect(priceListEntry(sizes, store, "ar")).toMatchObject({ price: 18000, from: true, detail: "\u2068L\u2069، \u2068S\u2069" });
    const same = product({ variants: [{ name: "L", price: 18000 }, { name: "S", price: 18000 }] });
    expect(priceListEntry(same, store, "ar").from).toBe(false);
  });

  it("puts the wholesale price first, with the store's own crossed out", () => {
    const item = { product_id: "p1", price_iqd: 21500, min_pieces: 6 };
    expect(priceListEntry(product(), item, "ar")).toMatchObject({ price: 21500, was: 29750, minPieces: 6 });
    expect(priceListEntry(product({ price: 21000 }), item, "ar").was).toBeNull();
  });

  it("says what a price is for when a product is sold by weight", () => {
    expect(priceListEntry(product({ sell_unit: "kg", unit_step: 0.25 }), store, "ar").detail).toBe("لكل 250 غم");
  });

  it("falls back to the brand once there are too many sizes to name", () => {
    const variants = ["36", "37", "38", "39", "40"].map((name) => ({ name, price: 1000 }));
    expect(priceListEntry(product({ size_ml: null, variants }), store, "ar").detail).toBe("Paris Corner");
  });
});

describe("the list", () => {
  const entries = Array.from({ length: 11 }, (_, i) =>
    priceListEntry(product({ id: `p${i}`, category: i % 2 ? "نسائية" : "رجالية", soldOut: i === 2 }), store, "ar"),
  );

  it("groups by category in the order the shop put them", () => {
    expect(groupPriceList(entries).map((g) => [g.category, g.entries.length])).toEqual([["رجالية", 6], ["نسائية", 5]]);
  });

  it("puts eight in a picture and leaves out what ran out", () => {
    const pictures = priceListPictures(entries);
    expect(pictures.map((p) => p.length)).toEqual([8, 2]);
    expect(pictures.flat().some((e) => e.id === "p2")).toBe(false);
  });
});

describe("the link", () => {
  it("is known by its path, with or without the store's base", () => {
    expect(isPriceListPath(priceListPath("a1b2c3d4e5f6"))).toBe(true);
    expect(isPriceListPath("/s/shop/l/a1b2c3d4e5f6")).toBe(true);
    expect(isPriceListPath("/products/l")).toBe(false);
  });

  it("is remembered for its own shop only", () => {
    const cookie = priceListCookieValue("shop-1", "a1b2c3d4e5f6");
    expect(priceListCodeFromCookie("shop-1", cookie)).toBe("a1b2c3d4e5f6");
    expect(priceListCodeFromCookie("shop-2", cookie)).toBeNull();
    expect(priceListCodeFromCookie("shop-1", "shop-1.<script>")).toBeNull();
  });
});

describe("PRICE_LIST_LOOKS", () => {
  it("are the looks the database keeps: a new one needs a migration first", () => {
    const migrations = path.resolve(__dirname, "../../supabase/migrations");
    const kept = readdirSync(migrations)
      .filter((name) => /^\d{14}_.*\.sql$/.test(name))
      .sort()
      .flatMap((name) => /CONSTRAINT price_lists_look_check CHECK \(look IN \(([^)]*)\)/.exec(readFileSync(path.join(migrations, name), "utf8"))?.[1] ?? [])
      .at(-1);
    expect([...(kept ?? "").matchAll(/'([a-z]+)'/g)].map((match) => match[1])).toEqual([...PRICE_LIST_LOOKS]);
  });
});
