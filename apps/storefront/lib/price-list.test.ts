import { beforeEach, describe, expect, it, vi } from "vitest";
import { createFakeSupabase } from "@/lib/testing/fake-supabase";
import type { Product, Tenant } from "./types";

vi.mock("next/headers", () => ({ cookies: vi.fn() }));
vi.mock("./supabase/server", () => ({ createSupabaseServiceClient: vi.fn() }));
vi.mock("./queries", () => ({ listPriceListProducts: vi.fn(), listCategories: vi.fn(async () => [{ id: "c1", name: "رجالية" }]) }));

import { readPriceList, storeColour } from "./price-list";
import { listPriceListProducts } from "./queries";
import { createSupabaseServiceClient } from "./supabase/server";

const TENANT = "f1e2d3c4-b5a6-4789-8f12-cd34ef567890";
const CODE = "a1b2c3d4e5f6";
const product = (id: string, over: Partial<Product> = {}) =>
  ({ id, name: `${id} long name`, display_name: id, slug: id, price: 29750, stock_quantity: 5, reserved_quantity: 1, category_id: "c1", image_url: null, ...over }) as Product;
const item = (product_id: string, price_iqd: number | null = null) => ({ product_id, price_iqd, min_pieces: price_iqd === null ? null : 6 });

function install(list: unknown) {
  const fake = createFakeSupabase({}, { rpc: { price_list_by_link: () => ({ data: list, error: null }) } });
  vi.mocked(createSupabaseServiceClient).mockReturnValue(fake.client);
  return fake;
}

beforeEach(() => vi.clearAllMocks());

describe("readPriceList", () => {
  it("keeps the shop's order, at the prices the store charges now, without what the store hides", async () => {
    const fake = install({ kind: "retail", look: "menu", items: [item("b"), item("gone"), item("a")] });
    vi.mocked(listPriceListProducts).mockResolvedValue([product("a", { price: 25000 }), product("b")]);
    const list = await readPriceList(TENANT, CODE, "ar");
    expect(fake.rpcCalls[0]?.args).toEqual({ _tenant_id: TENANT, _code: CODE });
    expect(list?.entries.map((e) => [e.name, e.price, e.category, e.soldOut])).toEqual([["b", 29750, "رجالية", false], ["a", 25000, "رجالية", false]]);
    expect(list?.products.a).toMatchObject({ href: "/products/a", price: 25000, left: 4 });
  });

  it("reads a product as sold out from its sizes when it has them", async () => {
    install({ kind: "wholesale", look: "poster", items: [item("a", 18000)] });
    vi.mocked(listPriceListProducts).mockResolvedValue([product("a", { sold_by_variant: true, variant_summary: [{ id: "v", name: "M", price: 29750, option_values: null, available: 0, image_url: null }] })]);
    const list = await readPriceList(TENANT, CODE, "ar");
    expect(list?.entries[0]).toMatchObject({ price: 18000, was: 29750, minPieces: 6, soldOut: true });
  });

  it("closes a product the shop marked sold out, whatever its sizes say", async () => {
    install({ kind: "retail", look: "menu", items: [item("a")] });
    vi.mocked(listPriceListProducts).mockResolvedValue([product("a", { stock_quantity: 0, reserved_quantity: 0, sold_by_variant: true, variant_summary: [{ id: "v", name: "M", option_values: null, available: 7, image_url: null }] })]);
    expect((await readPriceList(TENANT, CODE, "ar"))?.entries[0].soldOut).toBe(true);
  });

  it("prices a size without a price of its own as the store sells the product to this visitor", async () => {
    install({ kind: "retail", look: "menu", items: [item("a")] });
    const sizes = [{ id: "s", name: "S", option_values: null, available: 2, image_url: null }, { id: "l", name: "L", price: 40000, option_values: null, available: 2, image_url: null }];
    vi.mocked(listPriceListProducts).mockResolvedValue([product("a", { price: 34750, sold_by_variant: true, variant_summary: sizes })]);
    const list = await readPriceList(TENANT, CODE, "ar");
    expect(list?.entries[0]).toMatchObject({ price: 34750, from: true });
    expect(list?.products.a.variants.map((v) => v.price)).toEqual([34750, 40000]);
  });

  it("knows no list for a wrong code, and asks nothing for a broken one", async () => {
    const fake = install(null);
    expect(await readPriceList(TENANT, CODE, "ar")).toBeNull();
    expect(await readPriceList(TENANT, "nope", "ar")).toBeNull();
    expect(fake.rpcCalls).toHaveLength(1);
  });
});

describe("storeColour", () => {
  const shop = (over: Record<string, unknown>) => ({ store_config: {}, store_config_v2: null, branding: null, ...over }) as unknown as Tenant;

  it("is the colour the store itself wears: the new editor's, else the older settings'", () => {
    const v2 = { store_config_v2: { brand_kit: { colors: { primary: "#1c7a6c" } } } };
    const tokens = { store_config: { design_tokens: { colors: { primary: "#d6172f" } } } };
    const branding = { branding: { primary_color: "#1a2a6c" } };
    expect(storeColour(shop({ ...v2, ...tokens, ...branding }))).toBe("#1c7a6c");
    expect(storeColour(shop({ ...tokens, ...branding }))).toBe("#d6172f");
    expect(storeColour(shop(branding))).toBe("#1a2a6c");
    expect(storeColour(shop({}))).toBeNull();
  });
});
