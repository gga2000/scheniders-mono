// A store builder store's thank-you page is always built from its own
// config. With no sections it shows the default order confirmation, never
// the pre-builder page, which promised every shop's shoppers a call within
// 30 minutes, same-day dispatch and a check before paying.

import { describe, expect, it, vi } from "vitest";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { emptyStoreConfigV2, type StoreConfigV2 } from "@scheniders/shared";
import type { V2Page as V2PageComponent } from "@/components/v2-page";
import type { Tenant } from "@/lib/types";

let currentTenant: Tenant;

vi.mock("@/lib/tenant", () => ({
  getTenantBySlug: async () => currentTenant,
  getTenantByCustomDomain: async () => currentTenant,
}));

vi.mock("@/lib/queries", () => ({
  listProducts: async () => [],
  listCategories: async () => [],
}));

// V2Page reads cookies/headers; the body it renders is RenderPage, so the
// stand-in renders exactly that with the context the route built.
vi.mock("@/components/v2-page", async () => {
  const { RenderPage, toSectionTenant } = await import("@scheniders/sections");
  const { StoreBaseProvider } = await import("@/lib/store-context");
  return {
    V2Page: ({ page, runtime, renderCtx }: Parameters<typeof V2PageComponent>[0]) => (
      <StoreBaseProvider base="">
        <RenderPage
          page={page}
          runtime={runtime}
          renderCtx={{ ...renderCtx, tenant: toSectionTenant(renderCtx.tenant) }}
        />
      </StoreBaseProvider>
    ),
  };
});

// The pre-builder page's chrome reads the request; its body is the point.
vi.mock("@/components/schneiders/page-shell", () => ({
  SchneidersPageShell: ({ promo, children }: { promo?: React.ReactNode; children: React.ReactNode }) => (
    <div>
      {promo}
      {children}
    </div>
  ),
}));

function tenantWith(configure: (v2: StoreConfigV2) => void): Tenant {
  const v2 = emptyStoreConfigV2();
  v2.default_locale = "ar";
  v2.enabled_locales = ["ar"];
  configure(v2);
  return {
    id: "t1",
    business_name: "متجر العطور",
    slug: "shop",
    status: "active",
    branding: {},
    store_config_v2: v2,
  };
}

async function thankYouMarkup(): Promise<string> {
  const { default: CheckoutSuccessPage } = await import("./page");
  const tree = await CheckoutSuccessPage({
    params: Promise.resolve({ tenant: "shop" }),
    searchParams: Promise.resolve({ order: "SH-1001" }),
  });
  return renderToStaticMarkup(tree);
}

function expectNoPreBuilderPromises(html: string): void {
  expect(html).not.toContain("افحص"); // a check before paying
  expect(html).not.toContain("سنتصل بك"); // a call within N minutes
  expect(html).not.toContain("نفس اليوم"); // same-day dispatch
}

describe("thank-you page of a store builder store", () => {
  it("shows the order confirmation when the merchant removed every section", async () => {
    currentTenant = tenantWith((v2) => {
      const page = v2.pages.find((p) => p.page_id === "checkout_success");
      if (!page) throw new Error("no checkout_success page in the empty config");
      page.sections = [];
    });
    const html = await thankYouMarkup();
    expect(html).toContain('data-section-type="order_confirmation"');
    expect(html).toContain("شكراً على طلبك");
    expect(html).toContain("SH-1001");
    expectNoPreBuilderPromises(html);
  });

  it("shows it too when the config has no thank-you page", async () => {
    currentTenant = tenantWith((v2) => {
      v2.pages = v2.pages.filter((p) => p.page_id !== "checkout_success");
    });
    const html = await thankYouMarkup();
    expect(html).toContain('data-section-type="order_confirmation"');
    expectNoPreBuilderPromises(html);
  });
});
