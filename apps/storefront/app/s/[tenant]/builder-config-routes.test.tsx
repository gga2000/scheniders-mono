// A store renders from its store builder config only while that config's
// pages read as a list (isBuilderConfig), as its product, policy, contact,
// cart and checkout pages already decide. A config whose `pages` is
// anything else (EC7: a row patched by hand, or through the raw patch
// route) is no builder config on any route: home and the catalogue show the
// pre-builder store, the 404 page its plain fallback, a custom page is not
// found, and the editor preview says there is no builder page to show.
// These five used to decide by `store_config_v2 != null`, so four of them
// showed the builder's header and footer around a store whose other pages
// were the pre-builder ones, and the preview threw on `pages.find`.

import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { emptyStoreConfigV2, type StoreConfigV2 } from "@scheniders/shared";
import type { V2Page as V2PageComponent } from "@/components/v2-page";
import type { Tenant } from "@/lib/types";

let currentTenant: Tenant;

vi.mock("@/lib/tenant", () => ({
  getTenantBySlug: async () => currentTenant,
  getTenantByCustomDomain: async () => currentTenant,
  getTenantForPreview: async () => currentTenant,
  getTenantByCustomDomainForPreview: async () => currentTenant,
}));

vi.mock("@/lib/queries", () => ({
  listProducts: async () => [],
  listCategories: async () => [],
  listCategoryProductIds: async () => ({}),
  getTenantPublicStats: async () => null,
  getMaxDiscountPercent: async () => null,
  listAdProductIds: async () => [],
  listProductsByKeys: async () => [],
  listProductQuestions: async () => [],
  storeProductCount: async () => 99,
  getProductBySlug: async () => null,
  getCategoryBySlug: async () => null,
}));

vi.mock("@/lib/seo", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/seo")>()),
  getStorefrontBase: async () => ({ origin: "", storeBase: "", baseUrl: "" }),
}));

// The 404 page finds its store from the proxy's headers.
vi.mock("next/headers", () => ({
  headers: async () => new Headers({ host: "localhost:3001", "x-store-base": "/s/shop" }),
}));

// A page built from the builder config names itself.
vi.mock("@/components/v2-page", () => ({
  V2Page: ({ page }: Parameters<typeof V2PageComponent>[0]) => <main data-v2-page={page.page_id} />,
}));
vi.mock("@/components/schneiders-preview-live-renderer", () => ({
  SchneidersPreviewLiveRenderer: () => <main data-v2-page="preview" />,
}));
vi.mock("@/components/schneiders-preview-bridge", () => ({
  SchneidersPreviewBridge: () => null,
}));

// The pre-builder store: a marker for each of its pages.
vi.mock("@/templates/registry", () => ({
  getTemplate: () => () => <div data-legacy-page="home" />,
}));
vi.mock("@/components/schneiders/page-shell", () => ({
  SchneidersPageShell: ({ children }: { children: React.ReactNode }) => <div data-legacy-page="">{children}</div>,
}));
vi.mock("@/components/schneiders/search-view", () => ({
  SchneidersSearchView: () => <div data-legacy="catalogue" />,
}));

const NOT_FOUND = { digest: "NEXT_HTTP_ERROR_FALLBACK;404" };

/** A builder config with a custom page at /p/guide. */
function builderConfig(): StoreConfigV2 {
  const v2 = emptyStoreConfigV2();
  v2.custom_pages = [{ id: "c1", slug: "guide", sections: [] }];
  return v2;
}

/** The same config with `pages` written as something that is not a list. */
function malformedConfig(): StoreConfigV2 {
  return { ...builderConfig(), pages: {} } as unknown as StoreConfigV2;
}

function shop(v2: StoreConfigV2): Tenant {
  return {
    id: "t1",
    business_name: "متجر العطور",
    slug: "shop",
    status: "active",
    branding: {},
    store_config_v2: v2,
  };
}

const params = Promise.resolve({ tenant: "shop" });

const ROUTES = {
  home: async () => {
    const { default: StorefrontHome } = await import("./page");
    return renderToStaticMarkup(await StorefrontHome({ params, searchParams: Promise.resolve({}) }));
  },
  catalogue: async () => {
    const { default: AllProductsPage } = await import("./products/(catalogue)/page");
    return renderToStaticMarkup(await AllProductsPage({ params }));
  },
  notFound: async () => {
    const { default: NotFound } = await import("./not-found");
    return renderToStaticMarkup(await NotFound());
  },
  customPage: async () => {
    const { default: CustomPage } = await import("./p/[slug]/page");
    return renderToStaticMarkup(await CustomPage({ params: Promise.resolve({ tenant: "shop", slug: "guide" }) }));
  },
  preview: async () => {
    const { default: PreviewPage } = await import("../../%5Fpreview/[tenant]/[page_id]/page");
    return renderToStaticMarkup(
      await PreviewPage({
        params: Promise.resolve({ tenant: "shop", page_id: "home" }),
        searchParams: Promise.resolve({ token: "dev-preview-token", locale: "ar" }),
      }),
    );
  },
};

// The first load of a page compiles its whole import graph: every store
// section and look, past vitest's 5 s per-test limit on a CI runner. Load the
// routes once here, under the hook's own limit, so no single test carries that
// cost, however many looks there are.
beforeAll(async () => {
  await Promise.all([
    import("./page"),
    import("./products/(catalogue)/page"),
    import("./not-found"),
    import("./p/[slug]/page"),
    import("../../%5Fpreview/[tenant]/[page_id]/page"),
  ]);
}, 60_000);

beforeEach(() => {
  // The preview uses the dev token, which only works when no signing key is set.
  vi.stubEnv("PREVIEW_TOKEN_SECRET", "");
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "");
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("a store builder config renders the builder's pages on every route", () => {
  for (const [route, markup] of Object.entries(ROUTES)) {
    it(route, async () => {
      currentTenant = shop(builderConfig());
      expect(await markup()).toContain("data-v2-page");
    });
  }
});

describe("a config whose pages are not a list is no builder config on any route", () => {
  it("home shows the pre-builder store", async () => {
    currentTenant = shop(malformedConfig());
    const html = await ROUTES.home();
    expect(html).toContain('data-legacy-page="home"');
    expect(html).not.toContain("data-v2-page");
  });

  it("the catalogue shows the pre-builder product list", async () => {
    currentTenant = shop(malformedConfig());
    const html = await ROUTES.catalogue();
    expect(html).toContain('data-legacy="catalogue"');
    expect(html).not.toContain("data-v2-page");
  });

  it("the 404 page shows its plain fallback", async () => {
    currentTenant = shop(malformedConfig());
    const html = await ROUTES.notFound();
    expect(html).toContain("هاي الصفحة مو موجودة");
    expect(html).not.toContain("data-v2-page");
  });

  it("a custom page is not found", async () => {
    currentTenant = shop(malformedConfig());
    await expect(ROUTES.customPage()).rejects.toMatchObject(NOT_FOUND);
  });

  it("the editor preview says there is no builder page to show, and does not throw", async () => {
    currentTenant = shop(malformedConfig());
    const html = await ROUTES.preview();
    expect(html).toContain("No v2 config for “home”");
    expect(html).not.toContain("data-v2-page");
  });
});
