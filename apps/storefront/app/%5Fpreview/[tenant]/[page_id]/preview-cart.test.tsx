// @vitest-environment jsdom
// The editor canvas shows a sticky bar the same way on every page it can
// sit on, whatever the merchant previewed before in that browser: the
// preview's own cart starts with sample lines on the product page as on the
// cart and checkout pages, so a bar's button to the checkout is drawn there
// as a shopper with something in the cart sees it.

import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { emptyStoreConfigV2, type PageId, type StoreConfigV2 } from "@scheniders/shared";
import stickyCtaBar from "@scheniders/sections/sticky_cta_bar";
import { useCart } from "@/lib/cart-store";
import type { Product, Tenant } from "@/lib/types";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let currentTenant: Tenant;

/** The store's first products: the preview's sample lines, and the product
 *  page's product. */
const products = [
  { id: "p1", name: "حقيبة جلد", slug: "bag", price: 45_000, image_url: null },
  { id: "p2", name: "محفظة", slug: "wallet", price: 15_000, image_url: null },
] as Product[];

vi.mock("next/headers", () => ({ headers: async () => new Headers({ host: "localhost:3001" }) }));

vi.mock("@/lib/tenant", () => ({
  getTenantForPreview: async () => currentTenant,
  getTenantByCustomDomainForPreview: async () => currentTenant,
}));

/** Whether the store has a product of its own (false = a new store). */
let hasProducts = true;

vi.mock("@/lib/queries", () => ({
  listProducts: async () => (hasProducts ? products : []),
  listProductsByKeys: async () => [],
  storeProductCount: async () => (hasProducts ? 99 : 0),
  listCategories: async () => [],
  listCategoryProductIds: async () => ({}),
  getTenantPublicStats: async () => null,
  getMaxDiscountPercent: async () => null,
  getProductBySlug: async () => null,
  getCategoryBySlug: async () => null,
}));

vi.mock("@/templates/registry", () => ({
  getTemplate: () => () => null,
}));

vi.mock("@/components/schneiders-preview-bridge", () => ({
  SchneidersPreviewBridge: () => null,
}));

const BAR_PAGES: PageId[] = ["product", "cart"];

/** A builder store whose product, cart and checkout pages hold the default
 *  sticky bar (the five templates seed it on the product page), with a
 *  WhatsApp number. */
function storeWithBars(): Tenant {
  const v2: StoreConfigV2 = emptyStoreConfigV2();
  v2.default_locale = "ar";
  v2.enabled_locales = ["ar"];
  v2.pages = [...BAR_PAGES, "checkout" as const].map((page_id) => ({
    page_id,
    sections: [{ id: `bar-${page_id}`, type: "sticky_cta_bar", enabled: true, base: { ...stickyCtaBar.defaultProps } }],
  }));
  return {
    id: "t1",
    business_name: "بيت الحقائب",
    slug: "shop",
    status: "active",
    branding: {},
    store_config: { contact: { whatsapp_number: "07701234567" } },
    store_config_v2: v2,
    store_config_v2_draft: null,
  };
}

/** The preview route, loaded once. Its first import pulls in every store
 *  section, which on a busy CI runner takes most of a test's 5 s budget;
 *  loading it in a hook keeps that one-time cost out of the first test,
 *  which is about what the page draws, not how long its modules take. */
let PreviewPage: typeof import("./page").default;

beforeAll(async () => {
  PreviewPage = (await import("./page")).default;
}, 30_000);

/** Unmounts what the test mounted, failed or not. */
const unmounts: Array<() => void> = [];

/** The canvas: the preview route at its own path, mounted in the browser
 *  until the preview cart has loaded. */
async function mountPreview(pageId: PageId): Promise<HTMLElement> {
  window.history.replaceState(null, "", `/_preview/shop/${pageId}`);
  const tree = await PreviewPage({
    params: Promise.resolve({ tenant: "shop", page_id: pageId }),
    searchParams: Promise.resolve({ token: "dev-preview-token", locale: "ar" }),
  });
  const view = document.createElement("div");
  document.body.appendChild(view);
  const root = createRoot(view);
  unmounts.push(() => {
    act(() => root.unmount());
    view.remove();
  });
  await act(async () => {
    root.render(tree);
  });
  await act(async () => {
    await Promise.resolve();
  });
  return view;
}

beforeEach(() => {
  // The preview uses the dev token, which only works when no signing key is set.
  vi.stubEnv("PREVIEW_TOKEN_SECRET", "");
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "");
  window.localStorage.clear();
  useCart.setState({ items: [] });
  currentTenant = storeWithBars();
  hasProducts = true;
});

afterEach(() => {
  for (const unmount of unmounts.splice(0)) unmount();
  vi.unstubAllEnvs();
  useCart.setState({ items: [] });
  window.localStorage.clear();
  window.history.replaceState(null, "", "/");
});

describe("editor preview of a sticky bar that goes to the checkout", () => {
  for (const pageId of BAR_PAGES) {
    it(`draws its «كمّل طلبك» beside the WhatsApp on the ${pageId} page, from an empty preview cart`, async () => {
      const view = await mountPreview(pageId);
      const links = [...view.querySelectorAll('[role="region"] a')].map((a) => a.getAttribute("href"));
      expect(links).toEqual(["https://wa.me/9647701234567", "/_preview/shop/checkout"]);
      expect(view.querySelector('a[href="/_preview/shop/checkout"]')?.textContent).toBe("كمّل طلبك");
    });
  }

  it("draws none on the checkout page a store still holds one on: its form has an order bar", async () => {
    const view = await mountPreview("checkout");
    expect(view.querySelector('[data-section-type="sticky_cta_bar"]')?.childElementCount).toBe(0);
  });
});

describe("editor preview of a store with no product yet", () => {
  it("fills the cart with the example products and says they are examples", async () => {
    hasProducts = false;
    const v2 = currentTenant.store_config_v2;
    if (!v2) throw new Error("storeWithBars builds a builder config");
    v2.template = { direction_id: "scheniders_original", pack_id: "kids", version: 1, applied_at: "2026-12-17T00:00:00.000Z", source: "signup" };
    const view = await mountPreview("cart");
    expect(view.querySelector("[data-preview-examples-bar]")?.textContent).toContain("منتجات المثال");
    expect(useCart.getState().items.map((i) => i.name)).toEqual(["مكعبات خشب ملونة", "دبدوب ناعم"]);
  });

  it("shows no examples bar once the store has a product", async () => {
    const view = await mountPreview("cart");
    expect(view.querySelector("[data-preview-examples-bar]")).toBeNull();
  });
});
