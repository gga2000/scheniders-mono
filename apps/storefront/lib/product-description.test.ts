import { describe, expect, it, vi } from "vitest";
import { createFakeSupabase, type Row } from "@/lib/testing/fake-supabase";

// The merchant's description editor saves markup. No page, search result or
// link preview may show the tags: every reader gets the words, and only the
// product's own page gets their shape (headings, lists, bold) beside them.

const T = "tenant-a";
const product = (id: string, description: string | null): Row => ({
  id,
  tenant_id: T,
  slug: id,
  name: id,
  price: 20000,
  description,
  is_visible: true,
  status: "active",
  is_archived: false,
  is_supply: false,
});

const db = createFakeSupabase({
  products: [
    product("shaped", "<h2>بالعلبة</h2><ul><li><p><strong>شاحن</strong> سريع</p></li><li><p>جنطة &amp; مفتاح</p></li></ul>"),
    product("plain", "سطر أول\nسطر ثاني < 40"),
    product("none", null),
  ],
});
vi.mock("./cached-read", () => ({
  cachedRead: (_key: unknown, _opts: unknown, read: (health: unknown) => unknown) => read({}),
}));
vi.mock("./supabase/server", () => ({ createSupabasePublicClient: () => db.client }));
vi.mock("./photo-tests", () => ({
  withVisitorPhotos: async (_tenant: string, products: unknown[]) => products,
  withVisitorStrip: async (_tenant: string, _product: string, images: string[]) => images,
}));
vi.mock("./price-tests", () => ({ withVisitorPrices: async <P>(_tenantId: string, products: P) => products }));
vi.mock("./store-offers", () => ({ withOfferPrices: async <P>(_tenantId: string, products: P) => products }));

const { getProductBySlug, listProducts } = await import("./queries");

const WORDS = "بالعلبة\n• شاحن سريع\n• جنطة & مفتاح";

describe("a description written in the merchant's editor", () => {
  it("reads as words in every list, and keeps its shape on the product's page", async () => {
    const listed = (await listProducts(T, {})).find((p) => p.id === "shaped");
    expect(listed?.description).toBe(WORDS);
    expect(listed).not.toHaveProperty("description_rich");

    const page = await getProductBySlug(T, "shaped");
    expect(page?.description).toBe(WORDS);
    expect(page?.description_rich?.map((b) => b.kind)).toEqual(["heading", "list"]);
  });

  it("leaves plain words exactly as they were typed", async () => {
    const page = await getProductBySlug(T, "plain");
    expect(page?.description).toBe("سطر أول\nسطر ثاني < 40");
    expect(page).not.toHaveProperty("description_rich");
    expect((await getProductBySlug(T, "none"))?.description).toBeNull();
  });
});
