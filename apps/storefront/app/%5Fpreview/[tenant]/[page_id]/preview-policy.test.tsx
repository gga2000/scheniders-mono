// The editor preview shows a policy page as the store will show it once
// the merchant publishes: a page with no sections shows the policy built
// from the shop's settings, and those are the settings of the config being
// previewed (the draft, where the editor saves delivery fees and returns),
// not the ones live today.

import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { emptyStoreConfigV2, type PageConfig, type StoreConfigV2 } from "@scheniders/shared";
import type { SchneidersPreviewLiveRenderer as LiveRendererComponent } from "@/components/schneiders-preview-live-renderer";
import type { Tenant } from "@/lib/types";

let currentTenant: Tenant;
/** The page the route handed the live renderer. */
let handedPage: PageConfig | undefined;

/** The address the editor opened the preview on. */
let host = "localhost:3001";
vi.mock("next/headers", () => ({ headers: async () => new Headers({ host }) }));

vi.mock("@/lib/tenant", () => ({
  getTenantForPreview: async (slug: string) =>
    slug === "other" ? { ...currentTenant, id: "t2", slug: "other" } : currentTenant,
  getTenantByCustomDomainForPreview: async (domain: string) =>
    domain === "shop.example" ? currentTenant : null,
}));

vi.mock("@/lib/queries", () => ({
  listProducts: async () => [],
  listProductsByKeys: async () => [],
  listCategories: async () => [],
  listCategoryProductIds: async () => ({}),
  getTenantPublicStats: async () => null,
  getMaxDiscountPercent: async () => null,
  storeProductCount: async () => 99,
  getProductBySlug: async () => null,
  getCategoryBySlug: async () => null,
}));

vi.mock("@/templates/registry", () => ({
  getTemplate: () => () => null,
}));

// The live renderer is the client half; its first paint is the page the
// route hands it as the store shows it (withDefaultSections, as the real
// renderer does), rendered with the context the route built.
vi.mock("@/components/schneiders-preview-live-renderer", async () => {
  const { RenderPage, withDefaultSections } = await import("@scheniders/sections");
  return {
    SchneidersPreviewLiveRenderer: ({
      initialPageConfig,
      initialRuntime,
      renderCtx,
    }: Parameters<typeof LiveRendererComponent>[0]) => {
      handedPage = initialPageConfig;
      return (
        <RenderPage page={withDefaultSections(initialPageConfig)} runtime={initialRuntime} renderCtx={renderCtx} />
      );
    },
  };
});

vi.mock("@/components/schneiders-preview-bridge", () => ({
  SchneidersPreviewBridge: () => null,
}));

/** A builder config charging one delivery fee everywhere, policy pages empty. */
function configCharging(feeIqd: number): StoreConfigV2 {
  const v2 = emptyStoreConfigV2();
  v2.default_locale = "ar";
  v2.enabled_locales = ["ar"];
  v2.commerce = { shipping: { default_rate: { fee_iqd: feeIqd } } };
  return v2;
}

function tenant(published: StoreConfigV2, draft: StoreConfigV2 | null): Tenant {
  return {
    id: "t1",
    business_name: "بيت الحقائب",
    slug: "shop",
    status: "active",
    branding: {},
    store_config_v2: published,
    store_config_v2_draft: draft,
  };
}

// The first load of the preview route compiles its whole import graph: every store
// section and look, most of vitest's 5 s per-test limit on a CI runner. Load
// it once here, under the hook's own limit, so the first test does not
// carry that cost.
let PreviewPage: typeof import("./page").default;

beforeAll(async () => {
  PreviewPage = (await import("./page")).default;
}, 60_000);

async function previewMarkup(pageId: string): Promise<string> {
  const tree = await PreviewPage({
    params: Promise.resolve({ tenant: "shop", page_id: pageId }),
    searchParams: Promise.resolve({ token: "dev-preview-token", locale: "ar" }),
  });
  return renderToStaticMarkup(tree);
}

beforeEach(() => {
  // The preview uses the dev token, which only works when no signing key is set.
  vi.stubEnv("PREVIEW_TOKEN_SECRET", "");
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "");
});

afterEach(() => {
  host = "localhost:3001";
  vi.unstubAllEnvs();
});

describe("editor preview of a policy page", () => {
  it("shows the policy built from settings on a page with no sections", async () => {
    currentTenant = tenant(configCharging(4_000), null);
    const html = await previewMarkup("policy_shipping");
    expect(html).toContain("الشحن والتوصيل");
    expect(html).toContain("4,000");
    // The renderer gets the page as the merchant built it, so it knows the
    // built policy is a stand-in the editor cannot edit.
    expect(handedPage?.sections).toEqual([]);
  });

  it("shows it for a policy page the config does not list at all", async () => {
    const v2 = configCharging(4_000);
    v2.pages = v2.pages.filter((p) => p.page_id !== "policy_shipping");
    currentTenant = tenant(v2, null);
    const html = await previewMarkup("policy_shipping");
    expect(html).toContain("الشحن والتوصيل");
    expect(html).not.toContain("not present");
    expect(handedPage).toEqual({ page_id: "policy_shipping", sections: [] });
  });

  it("states the fee the merchant is about to publish, not the live one", async () => {
    currentTenant = tenant(configCharging(4_000), configCharging(7_000));
    const html = await previewMarkup("policy_shipping");
    expect(html).toContain("7,000");
    expect(html).not.toContain("4,000");
  });
});

describe("the address a preview opens on", () => {
  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_ROOT_DOMAIN", "usefermi.com");
    currentTenant = tenant(configCharging(4_000), null);
  });

  it("opens on the shop's own subdomain and own domain", async () => {
    for (const own of ["shop.usefermi.com", "shop.example"]) {
      host = own;
      expect(await previewMarkup("policy_shipping")).toContain("4,000");
    }
  });

  it("never opens on another shop's address, the root, or an unknown host", async () => {
    for (const foreign of ["other.usefermi.com", "usefermi.com", "stranger.example"]) {
      host = foreign;
      await expect(previewMarkup("policy_shipping")).rejects.toThrow(/NEXT_HTTP_ERROR_FALLBACK;404/);
    }
  });
});
