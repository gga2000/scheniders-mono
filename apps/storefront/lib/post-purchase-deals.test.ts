import { describe, it, expect, vi } from "vitest";
import type { StoreConfigV2 } from "@scheniders/shared";
import { createFakeSupabase, type Row } from "@/lib/testing/fake-supabase";
import { dealHoldSeconds, dealsOpenAtCheckout, thankYouPageShowsOffers } from "./post-purchase-deals";

// No price test runs here (lib/price-tests reads the request's cookies).
vi.mock("@/lib/price-tests", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/price-tests")>()),
  runningPriceTests: vi.fn(async () => []),
  runningPriceTestsFresh: vi.fn(async () => []),
  currentVisitorKey: vi.fn(async () => undefined),
}));

// =====================================================================
// The checkout asks these after the order is saved: whether the thank-you
// page opens on a deal, and how long the WhatsApp confirmation waits. A
// wrong "yes" covers the page and holds the confirmation for nothing; a
// throw here would fail a checkout whose order already exists.
// =====================================================================

const TENANT = "f1e2d3c4-b5a6-4789-8f12-cd34ef567890";
const FUSION = "a1b2c3d4-e5f6-4789-ab12-cd34ef567890";
const ENVOY = "d1b2c3d4-e5f6-4789-ab12-cd34ef567890";

const envoy: Row = {
  id: ENVOY,
  tenant_id: TENANT,
  name: "Envoy",
  short_name: null,
  image_url: null,
  tag_color: null,
  price: 24000,
  website_price: null,
  compare_at_price: 42000,
  status: "active",
  is_visible: true,
  is_archived: false,
  is_supply: false,
  stock_quantity: 5,
  reserved_quantity: 0,
};
const dealRow = {
  id: "e1b2c3d4-e5f6-4789-ab12-cd34ef567890",
  offer_product_id: ENVOY,
  trigger_product_ids: [FUSION],
  offer_price: 19000,
  window_minutes: 10,
  is_active: true,
  display_order: 0,
};
const fusionLine = [{ product_id: FUSION, quantity: 1, price: 36750 }];

function svc(failingTables: string[] = []) {
  return createFakeSupabase(
    { products: [envoy], product_tiered_pricing: [], product_variants: [] },
    { failingTables },
  ).client;
}

describe("dealsOpenAtCheckout", () => {
  it("opens the deal for an order holding its trigger, and holds WhatsApp past its window", async () => {
    const open = await dealsOpenAtCheckout(svc(), TENANT, fusionLine, { data: [dealRow], error: null });
    expect(open.map((d) => d.product.id)).toEqual([ENVOY]);
    expect(dealHoldSeconds(open)).toBe(10 * 60 + 30);
  });

  it.each(["product_variants", "products", "product_tiered_pricing"])(
    "opens nothing, and does not throw, when the %s read fails after the order is saved",
    async (table) => {
      const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
      const open = await dealsOpenAtCheckout(svc([table]), TENANT, fusionLine, { data: [dealRow], error: null });
      expect(open).toEqual([]);
      expect(dealHoldSeconds(open)).toBe(0);
      expect(error).toHaveBeenCalled();
      error.mockRestore();
    },
  );

  it("opens nothing when the deal rows could not be read", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const open = await dealsOpenAtCheckout(svc(), TENANT, fusionLine, { data: null, error: { message: "down" } });
    expect(open).toEqual([]);
    error.mockRestore();
  });
});

describe("thankYouPageShowsOffers", () => {
  const config = (sections: unknown[]) =>
    ({ pages: [{ page_id: "checkout_success", sections }] }) as unknown as StoreConfigV2;
  const offer = (over: Row = {}) => ({ id: "o", type: "post_purchase_offer", enabled: true, base: {}, ...over });

  it("is true when the page shows the section, or will get it added", () => {
    expect(thankYouPageShowsOffers(config([offer()]))).toBe(true);
    // No section placed: the success page adds one for a shop with offers.
    expect(thankYouPageShowsOffers(config([{ id: "c", type: "order_confirmation", enabled: true, base: {} }]))).toBe(true);
    expect(thankYouPageShowsOffers(config([]))).toBe(true);
    expect(thankYouPageShowsOffers(null)).toBe(true);
  });

  it("is false when the merchant placed the section and switched it off", () => {
    expect(thankYouPageShowsOffers(config([offer({ enabled: false })]))).toBe(false);
  });
});
