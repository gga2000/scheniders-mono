import { describe, it, expect, vi } from "vitest";
import { createFakeSupabase, type Row } from "@/lib/testing/fake-supabase";

// The product page offers an order-form add-on only inside the dates the
// merchant set on the Offers page (offers phase 2). The page is cached for
// 60 s, and the checkout re-checks the dates, so this is the shopper's view.

const T = "tenant-a";
const day = 86_400_000;
const product = (id: string, slug: string): Row => ({
  id,
  tenant_id: T,
  slug,
  name: id,
  price: 20000,
  is_visible: true,
  status: "active",
  is_archived: false,
  is_supply: false,
});
const bump = (id: string, starts_at: string | null, ends_at: string | null): Row => ({
  id,
  tenant_id: T,
  product_id: "main",
  bump_product_id: "addon",
  discount_percentage: 10,
  fixed_price: null,
  headline: null,
  description: null,
  is_active: true,
  display_order: 0,
  starts_at,
  ends_at,
});

const state = vi.hoisted(() => ({ client: null as unknown }));
vi.mock("./cached-read", () => ({
  cachedRead: (_key: unknown, _opts: unknown, read: (health: unknown) => unknown) => read({}),
}));
vi.mock("./supabase/server", () => ({ createSupabasePublicClient: () => state.client }));
// No price test runs: the page shows the catalogue price.
vi.mock("./photo-tests", () => ({
  withVisitorPhotos: async (_tenant: string, products: unknown[]) => products,
  withVisitorStrip: async (_tenant: string, _product: string, images: string[]) => images,
}));
vi.mock("./price-tests", () => ({ withVisitorPrices: async <P>(_tenantId: string, products: P) => products }));
// No offer runs either: the shop has no live offers.
vi.mock("./store-offers", () => ({ withOfferPrices: async <P>(_tenantId: string, products: P) => products }));

async function addOnsFor(bumps: Row[]) {
  state.client = createFakeSupabase({
    products: [product("main", "main"), product("addon", "addon")],
    product_order_bumps: bumps,
  }).client;
  vi.resetModules();
  const { getProductBySlug } = await import("./queries");
  const p = await getProductBySlug(T, "main");
  return (p?.order_bumps ?? []).map((b) => b.id);
}

describe("product page add-on dates", () => {
  it("shows an add-on with no dates, or inside them", async () => {
    const now = Date.now();
    expect(await addOnsFor([bump("open", null, null)])).toEqual(["open"]);
    expect(await addOnsFor([bump("running", new Date(now - day).toISOString(), new Date(now + day).toISOString())])).toEqual(["running"]);
  });

  it("hides an add-on before its start or after its end", async () => {
    const now = Date.now();
    expect(await addOnsFor([bump("soon", new Date(now + day).toISOString(), null), bump("ended", null, new Date(now - 1000).toISOString())])).toEqual([]);
  });
});
