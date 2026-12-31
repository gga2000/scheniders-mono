import { beforeEach, describe, expect, it, vi } from "vitest";
import { emptyStoreConfigV2, type SectionInstance, type StoreConfigV2 } from "@scheniders/shared";
import type { Category, Product, ProductVariant } from "@/lib/types";

const product = (id: string, extra: Partial<Product> = {}) => ({ id, name: id, slug: id, price: 40_000, image_url: `/${id}.jpg`, ...extra }) as Product;
const variant = (id: string, price: number | null) => ({ id, product_id: "p1", name: id, price, stock_quantity: 3, reserved_quantity: 0 }) as unknown as ProductVariant;

const reads = {
  images: [] as string[],
  variants: [] as ProductVariant[],
  offersOn: true,
};
const listProducts = vi.fn(async (_tenant: string, opts: { categoryId?: string; limit?: number } = {}) =>
  opts.categoryId ? [product("p1"), product("p3")] : [product("p1"), product("p2")].slice(0, opts.limit),
);
const listProductsByKeys = vi.fn(async (_tenant: string, keys: readonly string[], _opts?: object) => keys.map((key) => product(key)));
const listApprovedReviews = vi.fn<(tenant: string, product: string) => Promise<{ id: string }[]>>(async () => [{ id: "r1" }]);
const listCategoryCovers = vi.fn(async () => ({ c1: { count: 2, image: "/p1.jpg" } }));

vi.mock("@/lib/queries", () => ({
  getProductImages: async () => reads.images,
  getProductVariants: async () => reads.variants,
  getTenantPublicStats: async () => null,
  listApprovedReviews: (tenant: string, id: string) => listApprovedReviews(tenant, id),
  listCategories: async () => [{ id: "c1", slug: "frames" }, { id: "c2", slug: "sunglasses" }],
  listCategoryCovers: () => listCategoryCovers(),
  listCategoryProductIds: async () => ({ c1: ["p1", "p2"] }),
  listProducts: (tenant: string, opts?: object) => listProducts(tenant, opts),
  listProductsByKeys: (tenant: string, keys: readonly string[], opts?: object) => listProductsByKeys(tenant, keys, opts),
  listProductsInCategory: async () => [product("p2"), product("p1")],
  storeProductCount: async () => 0,
}));
vi.mock("@/lib/offer-gate", () => ({ storeOffersOn: async () => reads.offersOn }));
vi.mock("@/lib/store-offers", () => ({
  shopperOffers: async () => ({ offers: [], tests: [] }),
}));

const { loadCategoryProducts, loadPickedProducts, loadProductPage, menuCovers, withQuotedReviews } = await import("./page-data");

beforeEach(() => {
  reads.images = ["/a.jpg", "/b.jpg"];
  reads.variants = [variant("black", null), variant("gold", 45_000)];
  reads.offersOn = true;
  listCategoryCovers.mockClear();
  listProductsByKeys.mockClear();
  listApprovedReviews.mockClear();
});

describe("loadProductPage", () => {
  it("gives the page the product with its gallery, options at their price and reviews", async () => {
    const page = await loadProductPage("t1", product("p1"));
    expect(page.product.images).toEqual(["/a.jpg", "/b.jpg"]);
    expect(page.product.variants.map((v) => [v.id, v.price])).toEqual([
      ["black", 40_000],
      ["gold", 45_000],
    ]);
    expect(page.product.reviews).toHaveLength(1);
    expect(page.related.map((p) => p.id)).toEqual(["p1", "p2"]);
    expect(page.categoryProductIds).toEqual({ c1: ["p1", "p2"] });
  });

  it("falls back to the product's own photo when it has no gallery", async () => {
    reads.images = [];
    expect((await loadProductPage("t1", product("p1"))).product.images).toEqual(["/p1.jpg"]);
    expect((await loadProductPage("t1", product("p1", { image_url: null }))).product.images).toEqual([]);
  });

  it("offers the add-ons only while the shop's offers are on", async () => {
    const withBump = product("p1", { order_bumps: [{ id: "b1" }], order_bump_products: [product("p2")] } as Partial<Product>);
    expect((await loadProductPage("t1", withBump)).product.order_bumps).toHaveLength(1);
    reads.offersOn = false;
    const off = (await loadProductPage("t1", withBump)).product;
    expect(off.order_bumps).toEqual([]);
    expect(off.order_bump_products).toEqual([]);
  });
});

describe("withQuotedReviews", () => {
  const words = (enabled = true): SectionInstance => ({ id: "w", type: "buyer_words", enabled, base: {} });
  const shelf = [product("p1", { review_count: 2 }), product("p2", { review_count: 6 }), product("p3")];

  it("puts the buyers' words on the page's most reviewed product, and on no other", async () => {
    const page = await withQuotedReviews("t1", [words()], shelf);
    expect(listApprovedReviews.mock.calls).toEqual([["t1", "p2"]]);
    expect(page.map((p) => [p.id, p.reviews?.length ?? 0])).toEqual([["p1", 0], ["p2", 1], ["p3", 0]]);
  });

  it("reads none for a page that quotes nobody, or whose products have no review yet", async () => {
    expect(await withQuotedReviews("t1", [words(false)], shelf)).toBe(shelf);
    expect(await withQuotedReviews("t1", undefined, shelf)).toBe(shelf);
    const fresh = [product("p1", { review_count: 0 }), product("p3")];
    expect(await withQuotedReviews("t1", [words()], fresh)).toBe(fresh);
    expect(listApprovedReviews).not.toHaveBeenCalled();
  });

  it("shows the page without them when the reviews cannot be read", async () => {
    listApprovedReviews.mockResolvedValueOnce([]);
    expect(await withQuotedReviews("t1", [words()], shelf)).toBe(shelf);
  });
});

describe("loadCategoryProducts", () => {
  it("lists the products placed in the category once each, then the ones it is the main category of", async () => {
    expect((await loadCategoryProducts("t1", "c1")).map((p) => p.id)).toEqual(["p2", "p1", "p3"]);
  });
});

describe("loadPickedProducts", () => {
  const section = (type: string, base: Record<string, unknown>): SectionInstance => ({ id: type, type, enabled: true, base });

  it("reads only the picks the page did not load, whether named by id or by a link", async () => {
    const picks = [section("pegboard_hero", { product_ids: ["p1", "p9"] }), section("bento_links", { items: [{ href: "/products/p2" }, { href: "/products/p8" }] })];
    expect((await loadPickedProducts("t1", picks, [product("p1"), product("p2")])).map((p) => p.id)).toEqual(["p9", "p8"]);
    // Nothing on this page prints a product's details, so none are read.
    expect(listProductsByKeys).toHaveBeenCalledWith("t1", ["p9", "p8"], { withReviews: true, withAttributes: false });
  });

  it("reads the first products of each category a section opens on the page itself", async () => {
    const shelf = (id: string, ...ids: string[]) => [id, ids] as const;
    const shelves = {
      categories: [{ id: "c1", slug: "phones", name: "موبايلات" }, { id: "c2", slug: "cases", name: "كفرات" }, { id: "c3", slug: "empty", name: "فارغ" }] as Category[],
      category_product_ids: Object.fromEntries([shelf("c1", "p1", "p2", "p3"), shelf("c2", ...Array.from({ length: 9 }, (_, i) => `k${i}`))]),
    };
    const reads = async (items: { href: string }[]) => (await loadPickedProducts("t1", [section("bento_links", { items })], [product("p1")], null, shelves)).map((p) => p.id);
    expect(await reads([])).toEqual(["p2", "p3", "k0", "k1", "k2", "k3", "k4", "k5"]);
    expect(await reads([{ href: "/categories/phones" }, { href: "/categories/empty" }, { href: "/products/p9" }, { href: "/categories/phones" }])).toEqual(["p9", "p2", "p3"]);
  });

  it("brings the details along for a section that prints them", async () => {
    await loadPickedProducts("t1", [section("device_stage", { product_ids: ["p9"] })], []);
    expect(listProductsByKeys).toHaveBeenCalledWith("t1", ["p9"], { withReviews: true, withAttributes: true });
  });

  it("has nothing to read for a page that picks nothing", async () => {
    await loadPickedProducts("t1", [section("product_grid", { mode: "auto" })], [product("p1")]);
    await loadPickedProducts("t1", undefined, []);
    expect(listProductsByKeys.mock.calls.map(([, keys]) => keys)).toEqual([[], []]);
  });
});

describe("menuCovers", () => {
  const store = (base: Record<string, unknown>, template?: StoreConfigV2["template"]): StoreConfigV2 => ({
    ...emptyStoreConfigV2(),
    globals: { header: { id: "h", type: "site_header", enabled: true, base } },
    template,
  });

  it("reads the categories' covers only for a header a look draws", async () => {
    expect(await menuCovers("t1", store({ look_id: "t2_volt" }))).toEqual({ c1: { count: 2, image: "/p1.jpg" } });
    expect(await menuCovers("t1", store({}))).toBeUndefined();
    expect(await menuCovers("t1", emptyStoreConfigV2())).toBeUndefined();
    expect(listCategoryCovers).toHaveBeenCalledTimes(1);
  });

  it("counts a new store's examples in the categories they stand in", async () => {
    const template = { direction_id: "t5_lens", pack_id: "general", version: 1, applied_at: "2026-12-25", source: "signup" as const };
    const covers = await menuCovers("t1", store({ look_id: "t5_lens" }, template));
    expect(covers?.c1).toEqual({ count: 4, image: "/p1.jpg" });
    expect(covers?.c2).toEqual({ count: 5, image: expect.stringContaining("/looks/t5_lens/") });
  });

  it("counts the examples the editor's canvas shows, before the store has them", async () => {
    const example = product("example", { category_id: "c9" });
    expect(await menuCovers("t1", store({ look_id: "t5_lens" }), [example])).toMatchObject({ c9: { count: 1, image: "/example.jpg" } });
  });
});
