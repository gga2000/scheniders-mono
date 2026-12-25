// The editor's canvas draws the page shoppers get: a product with its
// options (one sold by colour is not "sold out") and the store's other
// products beside it, a category under its own name with its own products,
// and products under the thank-you message. The canvas once read less than
// the store does and showed merchants a page nobody else sees.

import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { emptyStoreConfigV2, type PageId } from "@scheniders/shared";
import type { SchneidersPreviewLiveRenderer as LiveRenderer } from "@/components/schneiders-preview-live-renderer";
import type { Category, Product, ProductVariant, Tenant } from "@/lib/types";
import { renderToStaticMarkup } from "react-dom/server";

type Handed = Parameters<typeof LiveRenderer>[0]["renderCtx"];
let handed: Handed | undefined;
let productsUrl: string | undefined;

const product = (id: string, extra: Partial<Product> = {}) =>
  ({ id, name: id, slug: id, price: 40_000, image_url: null, stock_quantity: 3, reserved_quantity: 0, ...extra }) as Product;
const PHONE = product("phone", { sold_by_variant: true });
const products = [PHONE, product("case"), product("charger")];
const categories = [
  { id: "c-empty", name: "ساعات", slug: "watches" },
  { id: "c-phones", name: "موبايلات", slug: "phones" },
] as Category[];

vi.mock("next/headers", () => ({ headers: async () => new Headers({ host: "localhost:3001" }) }));
vi.mock("@/lib/tenant", () => {
  const v2 = emptyStoreConfigV2();
  v2.pages = (["product", "category", "checkout_success"] as PageId[]).map((page_id) => ({ page_id, sections: [] }));
  v2.pages.push({ page_id: "about", sections: [{ id: "b", type: "pegboard_hero", enabled: true, base: { product_ids: ["charger", "p30"] } }] });
  const tenant = { id: "t1", business_name: "دجلة", slug: "shop", status: "active", branding: {}, store_config_v2: v2, store_config_v2_draft: null } as Tenant;
  return { getTenantForPreview: async () => tenant, getTenantByCustomDomainForPreview: async () => tenant };
});
vi.mock("@/lib/queries", () => ({
  listProducts: async (_t: string, o: { limit?: number; categoryId?: string } = {}) => (o.categoryId ? [] : products.slice(0, o.limit)),
  listProductsByKeys: async (_t: string, keys: string[]) => keys.map((key) => product(key)),
  listProductsInCategory: async (_t: string, id: string) => (id === "c-phones" ? [PHONE] : []),
  getProductBySlug: async (_t: string, key: string) => products.find((p) => p.id === key || p.slug === key) ?? null,
  getCategoryBySlug: async (_t: string, slug: string) => categories.find((c) => c.slug === slug) ?? null,
  getProductImages: async () => [],
  getProductVariants: async (_t: string, id: string) =>
    id === "phone" ? [{ id: "black", product_id: "phone", name: "أسود", price: null, stock_quantity: 3, reserved_quantity: 0 } as unknown as ProductVariant] : [],
  listApprovedReviews: async () => [],
  listCategories: async () => categories,
  listCategoryProductIds: async () => ({ "c-phones": ["phone"] }),
  listCategoryCovers: async () => ({}),
  getTenantPublicStats: async () => null,
  getMaxDiscountPercent: async () => null,
  storeProductCount: async () => 99,
}));
vi.mock("@/lib/offer-gate", () => ({ storeOffersOn: async () => true }));
vi.mock("@/lib/store-offers", () => ({ shopperOffers: async () => ({ offers: [], tests: [] }) }));
vi.mock("@/templates/registry", () => ({ getTemplate: () => () => null }));
vi.mock("@/components/schneiders-preview-bridge", () => ({ SchneidersPreviewBridge: () => null }));
vi.mock("@/components/preview-sample-cart", () => ({ PreviewSampleCart: () => null }));
vi.mock("@/components/schneiders-preview-live-renderer", () => ({
  SchneidersPreviewLiveRenderer: (props: Parameters<typeof LiveRenderer>[0]) => {
    handed = props.renderCtx;
    productsUrl = props.productsUrl;
    return null;
  },
}));

let PreviewPage: typeof import("./page").default;
beforeAll(async () => {
  PreviewPage = (await import("./page")).default;
}, 60_000);

beforeEach(() => {
  vi.stubEnv("PREVIEW_TOKEN_SECRET", "");
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "");
  handed = undefined;
});

async function canvas(page_id: PageId, search: Record<string, string> = {}): Promise<Handed> {
  renderToStaticMarkup(
    await PreviewPage({
      params: Promise.resolve({ tenant: "shop", page_id }),
      searchParams: Promise.resolve({ token: "dev-preview-token", locale: "ar", ...search }),
    }),
  );
  if (!handed) throw new Error("the canvas drew no page");
  return handed;
}

describe("the editor's canvas reads what the store reads", () => {
  it("shows the first product with its options and the other products beside it", async () => {
    const ctx = await canvas("product");
    expect(ctx.product?.id).toBe("phone");
    expect(ctx.product?.variants?.map((v) => [v.id, v.price])).toEqual([["black", 40_000]]);
    expect(ctx.products.map((p) => p.id)).toEqual(["phone", "case", "charger"]);
  });

  it("shows the product the editor names, and the first one when that is gone", async () => {
    expect((await canvas("product", { product_slug: "charger" })).product?.id).toBe("charger");
    expect((await canvas("product", { product_slug: "sold-long-ago" })).product?.id).toBe("phone");
  });

  it("shows the first category that holds products, a named one, or the whole store", async () => {
    const first = await canvas("category");
    expect(first.category?.slug).toBe("phones");
    expect(first.products.map((p) => p.id)).toEqual(["phone"]);
    expect((await canvas("category", { category_slug: "watches" })).category?.slug).toBe("watches");
    const all = await canvas("category", { category_slug: "" });
    expect(all.category).toBeUndefined();
    expect(all.products).toHaveLength(3);
  });

  it("reads a product picked by hand that is not among the page's own, and says where to ask for more", async () => {
    expect((await canvas("about")).picked_products?.map((p) => p.id)).toEqual(["p30"]);
    expect(productsUrl).toBe("/api/preview-products?tenant=shop&token=dev-preview-token");
  });

  it("has products to show under the thank-you message", async () => {
    expect((await canvas("checkout_success")).products).toHaveLength(3);
  });
});
