import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Product, ProductVariant } from "@/lib/types";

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
const listCategoryCovers = vi.fn(async () => ({ c1: { count: 2, image: "/p1.jpg" } }));

vi.mock("@/lib/queries", () => ({
  getProductImages: async () => reads.images,
  getProductVariants: async () => reads.variants,
  getTenantPublicStats: async () => null,
  listApprovedReviews: async () => [{ id: "r1" }],
  listCategoryCovers: () => listCategoryCovers(),
  listCategoryProductIds: async () => ({ c1: ["p1", "p2"] }),
  listProducts: (tenant: string, opts?: object) => listProducts(tenant, opts),
  listProductsInCategory: async () => [product("p2"), product("p1")],
}));
vi.mock("@/lib/offer-gate", () => ({ storeOffersOn: async () => reads.offersOn }));
vi.mock("@/lib/store-offers", () => ({
  shopperOffers: async () => ({ offers: [], tests: [] }),
}));

const { loadCategoryProducts, loadProductPage, menuCovers } = await import("./page-data");

beforeEach(() => {
  reads.images = ["/a.jpg", "/b.jpg"];
  reads.variants = [variant("black", null), variant("gold", 45_000)];
  reads.offersOn = true;
  listCategoryCovers.mockClear();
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

describe("loadCategoryProducts", () => {
  it("lists the products placed in the category once each, then the ones it is the main category of", async () => {
    expect((await loadCategoryProducts("t1", "c1")).map((p) => p.id)).toEqual(["p2", "p1", "p3"]);
  });
});

describe("menuCovers", () => {
  const header = (base: Record<string, unknown>) => ({ header: { id: "h", type: "site_header", enabled: true, base } });

  it("reads the categories' covers only for a header a look draws", async () => {
    expect(await menuCovers("t1", header({ look_id: "t2_volt" }))).toEqual({ c1: { count: 2, image: "/p1.jpg" } });
    expect(await menuCovers("t1", header({}))).toBeUndefined();
    expect(await menuCovers("t1", null)).toBeUndefined();
    expect(listCategoryCovers).toHaveBeenCalledTimes(1);
  });
});
