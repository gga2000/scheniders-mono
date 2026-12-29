// A new store's example products stand in its starter categories, and every
// place that lists the categories says so: the buttons over the product list
// and the menu read the placement table, where an example has no row, so a
// new store's categories were full on their own pages and nowhere else.

import { expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { emptyStoreConfigV2 } from "@scheniders/shared";
import type { V2Page as V2PageComponent } from "@/components/v2-page";
import type { Category, Product, Tenant } from "@/lib/types";

const CATS = { id: "c-cats", slug: "cats", name: "قطط" } as Category;
const own = { id: "own", slug: "own", name: "صحن", price: 5_000, category_id: CATS.id } as Product;

vi.mock("@/lib/tenant", () => ({
  getTenantBySlug: async (): Promise<Tenant> => ({
    id: "t1",
    business_name: "بيت القطط",
    slug: "shop",
    status: "active",
    branding: {},
    store_config_v2: {
      ...emptyStoreConfigV2(),
      template: { direction_id: "t5_paw", pack_id: "general", version: 1, applied_at: "2026-12-25", source: "signup" },
    },
  }),
}));
vi.mock("@/lib/queries", () => ({
  listProducts: async () => [own],
  listCategories: async () => [CATS],
  listCategoryProductIds: async () => ({ [CATS.id]: [own.id] }),
  listProductsByKeys: async () => [],
  getTenantPublicStats: async () => null,
  getMaxDiscountPercent: async () => null,
  storeProductCount: async () => 1,
}));
vi.mock("@/lib/seo", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/seo")>()),
  getStorefrontBase: async () => ({ origin: "", storeBase: "", baseUrl: "" }),
}));
vi.mock("next/headers", () => ({ headers: async () => new Headers({ host: "localhost:3001" }) }));

let handed: Parameters<typeof V2PageComponent>[0]["renderCtx"] | undefined;
vi.mock("@/components/v2-page", () => ({
  V2Page: ({ renderCtx }: Parameters<typeof V2PageComponent>[0]) => {
    handed = renderCtx;
    return null;
  },
}));

const params = Promise.resolve({ tenant: "shop" });

it.each([
  ["home", async () => (await import("./page")).default({ params, searchParams: Promise.resolve({}) })],
  ["the product list", async () => (await import("./products/(catalogue)/page")).default({ params })],
])(
  "%s counts a new store's examples in their category",
  async (_name, page) => {
    renderToStaticMarkup(await page());
    const standing = handed?.products.filter((p) => p.category_id === CATS.id).map((p) => p.id) ?? [];
    expect(standing.length).toBeGreaterThan(1);
    expect(handed?.category_product_ids).toEqual({ [CATS.id]: standing });
  },
  60_000,
);
