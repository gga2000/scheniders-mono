// A store builder store's thank-you page is always built from its own
// config. With no sections it shows the default order confirmation, never
// the pre-builder page, which promised every shop's shoppers a call within
// 30 minutes, same-day dispatch and a check before paying. A store without
// a builder config shows that same order confirmation in the pre-builder
// chrome.

import { beforeAll, describe, expect, it, vi } from "vitest";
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

/** Does the shop have offers (plan, not paused)? */
let offersOn = false;
vi.mock("@/lib/offer-gate", () => ({ storeOffersOn: async () => offersOn }));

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

// The pre-builder page's chrome reads the request; its body is the point,
// and so is its promo bar: left unset, the chrome shows the platform's own
// default promo («24h Delivery • Cash on Delivery • 15% Off First Order»).
vi.mock("@/components/schneiders/page-shell", () => ({
  SchneidersPageShell: ({ promo, children }: { promo?: string | null; children: React.ReactNode }) => (
    <div data-pre-builder-chrome="">
      {promo === undefined ? <p data-default-promo="" /> : promo}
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

// The first load of the page compiles its whole import graph: every store
// section and look, most of vitest's 5 s per-test limit on a CI runner. Load
// it once here, under the hook's own limit, so the first test does not
// carry that cost.
beforeAll(async () => {
  await import("./page");
}, 60_000);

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
  expect(html).not.toMatch(/\d+ دقيقة|within \d+ min|same day|Inspect/i);
}

/** A tenant without a store builder config, or with one whose pages do not
 *  read as a list (EC7): its pages render in the pre-builder chrome. */
function withoutBuilder(v2: StoreConfigV2 | null): Tenant {
  return {
    id: "t1",
    business_name: "متجر العطور",
    slug: "shop",
    status: "active",
    branding: {},
    store_config: { contact: { whatsapp_number: "07701234567" } },
    store_config_v2: v2,
  };
}

function malformed(locale: "ar" | "en"): StoreConfigV2 {
  return { ...emptyStoreConfigV2(), default_locale: locale, pages: {} } as unknown as StoreConfigV2;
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

describe("the after-order offer on the thank-you page", () => {
  const OFFER = 'data-section-type="post_purchase_offer"';
  const withSection = (enabled: boolean) =>
    tenantWith((v2) => {
      const page = v2.pages.find((p) => p.page_id === "checkout_success");
      if (!page) throw new Error("no checkout_success page in the empty config");
      page.sections = [...page.sections, { id: "c2", type: "post_purchase_offer", enabled, base: {} }];
    });

  it("is added for a shop with offers that never placed it", async () => {
    offersOn = true;
    currentTenant = tenantWith(() => undefined);
    expect(await thankYouMarkup()).toContain(OFFER);
    currentTenant = withoutBuilder(null);
    expect(await thankYouMarkup()).toContain(OFFER);
    offersOn = false;
  });

  it("is not added for a shop without offers", async () => {
    offersOn = false;
    currentTenant = tenantWith(() => undefined);
    expect(await thankYouMarkup()).not.toContain(OFFER);
  });

  it("stays off where the merchant switched it off", async () => {
    offersOn = true;
    currentTenant = withSection(false);
    expect(await thankYouMarkup()).not.toContain(OFFER);
    offersOn = false;
  });
});

describe("thank-you page of a store without a builder config", () => {
  for (const [name, v2] of [
    ["no builder config", null],
    ["pages that do not read as a list (EC7)", malformed("ar")],
  ] as const) {
    it(`${name}: shows the same order confirmation, no call time, same-day dispatch or check before paying`, async () => {
      currentTenant = withoutBuilder(v2);
      const html = await thankYouMarkup();
      expect(html).toContain("data-pre-builder-chrome");
      expect(html).toContain('data-section-type="order_confirmation"');
      expect(html).toContain("شكراً على طلبك");
      expect(html).toContain("راح نتواصل وياك على رقمك حتى نأكد الطلب والعنوان قبل ما يطلع.");
      expect(html).toContain("SH-1001");
      // The shop's own WhatsApp, from its settings.
      expect(html).toContain("https://wa.me/9647701234567");
      expectNoPreBuilderPromises(html);
      // Nor the chrome's default promo bar.
      expect(html).not.toContain("data-default-promo");
    });
  }

  it("says the same in English", async () => {
    currentTenant = withoutBuilder(malformed("en"));
    const html = await thankYouMarkup();
    expect(html).toContain('data-section-type="order_confirmation"');
    expect(html).toContain("Thank you for your order");
    expectNoPreBuilderPromises(html);
  });
});
