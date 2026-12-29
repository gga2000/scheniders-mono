// The list a search engine reads must hold the products the shopper sees on
// the grid, and no others.

import { describe, expect, it } from "vitest";
import type { PageConfig, RuntimeContext, SectionInstance } from "@scheniders/shared";
import { buildGridItemList } from "./page-structured-data";

type Ctx = Parameters<typeof buildGridItemList>[1];

const GOODS = ["chair", "mouse", "keyboard", "headset", "mic", "pad", "lamp"].map((id, i) => ({
  id,
  slug: id,
  name: id,
  price: 90_000 - i * 1_000,
  image_url: `https://shop.example/${id}.jpg`,
  stock_quantity: 5,
  category_id: null,
}));
const ctx = { tenant: { id: "t1", slug: "shop" }, products: GOODS, categories: [], category_product_ids: {} } as unknown as Ctx;
const runtime = { page_id: "home", breakpoint: "mobile", locale: "ar", audience_segments: [], ab_test_arms: {}, now: new Date("2026-12-28T00:00:00Z") } as unknown as RuntimeContext;
const section = (type: string, base: Record<string, unknown>, over: Partial<SectionInstance> = {}) => ({ id: type, type, enabled: true, base, ...over }) as SectionInstance;
const listed = (...sections: SectionInstance[]) => {
  const list = buildGridItemList({ sections } as unknown as PageConfig, ctx, runtime, "https://shop.example");
  return (list?.itemListElement as { name: string }[] | undefined)?.map((item) => item.name) ?? null;
};

const grid = (query: Record<string, unknown> = {}) => section("product_grid", { mode: "auto", query: { sort: "newest", limit: 10, ...query }, heading_i18n: { ar: "على الرف" } });
const desk = section("setup_builder", { items: [] });

describe("buildGridItemList", () => {
  it("lists what the grid shows, in its order", () => {
    expect(listed(grid({ limit: 3 }))).toEqual(["chair", "mouse", "keyboard"]);
  });

  it("leaves out what the grid leaves out because it stands above", () => {
    expect(listed(desk, grid({ skip_shown: true }))).toEqual(["lamp"]);
    expect(listed(desk, grid())).toEqual(GOODS.map((p) => p.name));
  });

  it("reads the first grid the shopper sees, and says nothing without one", () => {
    expect(listed({ ...grid({ limit: 1 }), enabled: false }, grid({ limit: 2 }))).toEqual(["chair", "mouse"]);
    expect(listed(desk)).toBeNull();
  });
});
