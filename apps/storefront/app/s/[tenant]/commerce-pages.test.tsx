// A store builder store's checkout, cart and tracking pages are always
// built from its own config. With no sections, or no such page, each shows
// the sections shoppers order and track with, never the pre-builder page:
// that checkout promised every shop's shoppers "You'll get a call within
// 30 min" and to pay "inspect first", whatever the shop had set, in English.

import { beforeAll, describe, expect, it, vi } from "vitest";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { emptyStoreConfigV2, type PageId, type StoreConfigV2 } from "@scheniders/shared";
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

// The builder page names the sections it renders.
vi.mock("@/components/v2-page", () => ({
  V2Page: ({ page }: Parameters<typeof V2PageComponent>[0]) => (
    <main data-v2-page="">
      {page.sections.map((s) => (
        <section key={s.id} data-section-type={s.type} />
      ))}
    </main>
  ),
}));

// The pre-builder pages: their promo line and a marker for their body.
vi.mock("@/components/schneiders/page-shell", () => ({
  SchneidersPageShell: ({ promo, children }: { promo?: React.ReactNode; children: React.ReactNode }) => (
    <div data-legacy-page="">
      {promo}
      {children}
    </div>
  ),
}));
vi.mock("@/components/schneiders/checkout-form", () => ({ SchneidersCheckoutForm: () => <div data-legacy="checkout" /> }));
vi.mock("@/components/schneiders/cart-view", () => ({ SchneidersCartView: () => <div data-legacy="cart" /> }));
vi.mock("@/components/schneiders/track-form", () => ({ SchneidersTrackForm: () => <div data-legacy="track" /> }));

function tenantWith(configure: (v2: StoreConfigV2) => void): Tenant {
  const v2 = emptyStoreConfigV2();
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

const params = Promise.resolve({ tenant: "shop" });

type CheckoutPage = (typeof import("./checkout/page"))["default"];
type CartPage = (typeof import("./cart/page"))["default"];
type TrackPage = (typeof import("./track/page"))["default"];
let pages: { checkout: CheckoutPage; cart: CartPage; track: TrackPage };

// The first load of a page compiles its whole import graph (about 4 s cold,
// past vitest's 5 s per-test limit on a busy CI runner). Load the three once
// here, under the hook's own limit, so no single test carries that cost.
beforeAll(async () => {
  const [checkout, cart, track] = await Promise.all([import("./checkout/page"), import("./cart/page"), import("./track/page")]);
  pages = { checkout: checkout.default, cart: cart.default, track: track.default };
}, 60_000);

async function markup(pageId: "checkout" | "cart" | "track"): Promise<string> {
  if (pageId === "checkout") return renderToStaticMarkup(await pages.checkout({ params }));
  if (pageId === "cart") return renderToStaticMarkup(await pages.cart({ params }));
  return renderToStaticMarkup(await pages.track({ params, searchParams: Promise.resolve({}) }));
}

const SHOWN: Record<"checkout" | "cart" | "track", string[]> = {
  checkout: ["checkout_form", "checkout_order_summary"],
  cart: ["cart_line_items", "cart_summary"],
  track: ["order_tracker"],
};

function sectionTypes(html: string): string[] {
  return Array.from(html.matchAll(/data-section-type="([^"]+)"/g), (m) => m[1] ?? "");
}

describe("checkout, cart and tracking pages of a store builder store", () => {
  for (const pageId of ["checkout", "cart", "track"] as const) {
    it(`${pageId}: shows its sections when the merchant removed every one`, async () => {
      currentTenant = tenantWith((v2) => {
        const page = v2.pages.find((p) => p.page_id === pageId);
        if (!page) throw new Error(`no ${pageId} page in the empty config`);
        page.sections = [];
      });
      const html = await markup(pageId);
      expect(sectionTypes(html)).toEqual(SHOWN[pageId]);
      expect(html).not.toContain("data-legacy");
      expect(html).not.toContain("call within");
    });

    it(`${pageId}: shows them too when the config has no such page`, async () => {
      currentTenant = tenantWith((v2) => {
        v2.pages = v2.pages.filter((p) => p.page_id !== (pageId satisfies PageId));
      });
      const html = await markup(pageId);
      expect(sectionTypes(html)).toEqual(SHOWN[pageId]);
      expect(html).not.toContain("data-legacy");
    });
  }

  it("keeps the pre-builder checkout for a store without a builder config", async () => {
    currentTenant = { ...tenantWith(() => undefined), store_config_v2: null };
    const html = await markup("checkout");
    expect(html).toContain('data-legacy="checkout"');
  });
});
