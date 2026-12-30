import { beforeEach, describe, expect, it, vi } from "vitest";
import { createFakeSupabase, type FakeSupabaseOptions, type Row } from "@/lib/testing/fake-supabase";
import { CatalogLookupError } from "./catalog-lookup";
import type { Product } from "./types";

// The page behind a shop's price list link reads up to 200 products at once
// and takes orders on what it shows, so nothing may go missing quietly.

const T = "tenant-a";
const TEST_PRICE = 34750;

const state = vi.hoisted(() => ({ client: null as unknown, tested: "" }));
vi.mock("./cached-read", () => ({
  cachedRead: (_key: unknown, _opts: unknown, read: (health: unknown) => unknown) => read({}),
}));
vi.mock("./supabase/server", () => ({ createSupabasePublicClient: () => state.client }));
vi.mock("./photo-tests", () => ({
  withVisitorPhotos: async (_tenant: string, products: unknown[]) => products,
  withVisitorStrip: async (_tenant: string, _product: string, images: string[]) => images,
}));
vi.mock("./price-tests", () => ({
  withVisitorPrices: async (_tenantId: string, products: Product[]) => products.map((p) => (p.id === state.tested ? { ...p, price: TEST_PRICE } : p)),
}));
vi.mock("./store-offers", () => ({ withOfferPrices: async <P>(_tenantId: string, products: P) => products }));

import { listPriceListProducts, listProducts } from "./queries";

const product = (id: string, more: Row = {}): Row => ({
  id, tenant_id: T, name: id, price: 29750, is_visible: true, status: "active", is_archived: false, is_supply: false, ...more,
});
const size = (id: string, product_id: string, price: number | null): Row => ({
  id, product_id, tenant_id: T, name: id, price, option_values: { المقاس: id }, stock_quantity: 5, reserved_quantity: 0, image_url: null, is_enabled: true,
});
const store = (tables: Record<string, Row[]>, options?: FakeSupabaseOptions) => {
  state.client = createFakeSupabase(tables, options).client;
};

beforeEach(() => {
  state.tested = "";
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("listPriceListProducts", () => {
  it("reads a long list whole, without what the store hides or another shop sells", async () => {
    const many = Array.from({ length: 200 }, (_, i) => product(`p${i}`));
    store({ products: [...many, product("hidden", { is_visible: false }), product("other", { tenant_id: "tenant-b" })] });
    const read = await listPriceListProducts(T, [...many.map((p) => String(p.id)), "hidden", "other"]);
    expect(new Set(read.map((p) => p.id))).toEqual(new Set(many.map((p) => p.id)));
  });

  it("keeps every size of a shop with more of them than one answer holds", async () => {
    const sizes = Array.from({ length: 1005 }, (_, i) => size(`s${i}`, i < 1003 ? "shoes" : "shirt", null));
    store({ products: [product("shoes"), product("shirt")], product_variants: sizes });
    const read = await listPriceListProducts(T, ["shoes", "shirt"]);
    expect(read.map((p) => [p.id, p.variant_summary?.length])).toEqual([["shoes", 1003], ["shirt", 2]]);
  });

  it("moves a size with no price of its own when a price test moves the product", async () => {
    state.tested = "envoy";
    store({ products: [product("envoy")], product_variants: [size("S", "envoy", null), size("L", "envoy", 40000)] });
    const [envoy] = await listPriceListProducts(T, ["envoy"]);
    expect(envoy.price).toBe(TEST_PRICE);
    expect(envoy.variant_summary?.map((v) => v.price)).toEqual([undefined, 40000]);
  });

  it("fails rather than show a short list, or sizes as one thing", async () => {
    store({ products: [product("envoy")] }, { failingTables: ["products"] });
    await expect(listPriceListProducts(T, ["envoy"])).rejects.toBeInstanceOf(CatalogLookupError);
    store({ products: [product("envoy")] }, { failingTables: ["product_variants"] });
    await expect(listPriceListProducts(T, ["envoy"])).rejects.toBeInstanceOf(CatalogLookupError);
    // The store's other pages go on without the sizes, and the checkout still asks for one.
    await expect(listProducts(T, { limit: 1 })).resolves.toMatchObject([{ id: "envoy" }]);
  });
});
