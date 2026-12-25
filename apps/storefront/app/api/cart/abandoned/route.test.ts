import { createHash } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// No price test runs unless a test sets one (lib/price-tests).
// The browser carries no code (lib/offer-key).
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }) }));
vi.mock("@/lib/price-tests", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/price-tests")>()),
  runningPriceTests: vi.fn(async () => []),
  runningPriceTestsFresh: vi.fn(async () => []),
  currentVisitorKey: vi.fn(async () => undefined),
}));
vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServiceClient: vi.fn(),
}));
vi.mock("@/lib/route-guards", () => ({
  resolveStoreTenant: vi.fn(),
}));
vi.mock("@/lib/rate-limit", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/rate-limit")>();
  return { ...actual, consumeRateLimit: vi.fn() };
});

import { POST } from "./route";
import { createSupabaseServiceClient } from "@/lib/supabase/server";
import { currentVisitorKey } from "@/lib/price-tests";
import { resolveStoreTenant } from "@/lib/route-guards";
import { consumeRateLimit } from "@/lib/rate-limit";
import { DUPLICATE_ORDER_WINDOW_MINUTES } from "@/lib/order-duplicate-guard";
import {
  createFakeSupabase,
  type FakeSupabase,
  type FakeSupabaseOptions,
  type Row,
} from "@/lib/testing/fake-supabase";
import type { Tenant } from "@/lib/types";

// The route decides WHAT a capture is (store, phone, catalogue lines,
// consent) and hands it to capture_storefront_cart. What that does to an
// existing row (keep an open row's reminder and consent, leave a fresh
// recovery alone, reopen an old one) is SQL. Those rules are
// capture_abandoned_cart's, pinned by the regression script
// packages/supabase/tests/capture_abandoned_cart.sql (run it against the
// database); here the double records the call.

const TENANT_ID = "f1e2d3c4-b5a6-4789-8f12-cd34ef567890";
const OTHER_TENANT_ID = "9e8d7c6b-5a49-4382-9716-05f4e3d2c1b0";
const PRODUCT_ID = "a1b2c3d4-e5f6-4789-ab12-cd34ef567890";
const SIZED_PRODUCT_ID = "d4e5f6a7-b8c9-4012-9e45-f6a7b8c9d0e1";
const OTHER_PRODUCT_ID = "b2c3d4e5-f6a7-4890-bc23-de45f6a7b8c9";
const VARIANT_ID = "c3d4e5f6-a7b8-4901-8d34-ef56a7b8c9d0";
const DISABLED_VARIANT_ID = "e5f6a7b8-c9d0-4123-8f56-a7b8c9d0e1f2";
const CONSENT = "ممكن نراسلك واتساب بخصوص طلبك";
const ALLOW = { allowed: true, remaining: 10, retryAfterSeconds: 0 };
const DENY = { allowed: false, remaining: 0, retryAfterSeconds: 42 };

function tenant(overrides: Partial<Tenant> = {}): Tenant {
  return {
    id: TENANT_ID,
    business_name: "Store",
    slug: "shop",
    status: "active",
    ...overrides,
  } as unknown as Tenant;
}

function req(
  body: unknown,
  headers: Record<string, string> = {},
  omit: readonly string[] = [],
): Request {
  const h = new Headers({
    "content-type": "application/json",
    host: "shop.scheniders.test",
    "x-forwarded-for": "1.2.3.4",
    ...headers,
  });
  for (const name of omit) h.delete(name);
  return new Request("https://shop.scheniders.test/api/cart/abandoned", {
    method: "POST",
    headers: h,
    body: JSON.stringify(body),
  });
}

const product = (id: string, tenantId: string, name: string, price: number): Row => ({
  id,
  tenant_id: tenantId,
  name,
  price,
  website_price: null,
  status: "active",
  is_visible: true,
  is_archived: false,
  is_supply: false,
});

function install(options: FakeSupabaseOptions = {}, more: Record<string, Row[]> = {}): FakeSupabase {
  const fake = createFakeSupabase(
    {
      products: [
        product(PRODUCT_ID, TENANT_ID, "عطر", 25000),
        // Sold by variant: a line for it must name an enabled variant.
        product(SIZED_PRODUCT_ID, TENANT_ID, "قميص", 20000),
        product(OTHER_PRODUCT_ID, OTHER_TENANT_ID, "Other", 9000),
      ],
      product_variants: [
        { id: VARIANT_ID, product_id: SIZED_PRODUCT_ID, tenant_id: TENANT_ID, price: 30000, is_enabled: true },
        {
          id: DISABLED_VARIANT_ID,
          product_id: SIZED_PRODUCT_ID,
          tenant_id: TENANT_ID,
          price: 31000,
          is_enabled: false,
        },
      ],
      abandoned_carts: [],
      ...more,
    },
    {
      ...options,
      rpc: { capture_storefront_cart: () => ({ data: true, error: null }), ...options.rpc },
    },
  );
  vi.mocked(createSupabaseServiceClient).mockReturnValue(fake.client);
  return fake;
}

const line = { product_id: PRODUCT_ID, variant_id: null, quantity: 2 };
const phoneKey = (tenantId: string, phone: string): string =>
  createHash("sha256").update(`${tenantId}:${phone}`).digest("hex").slice(0, 32);
const consentVersion = (text: string): string =>
  `sha256:${createHash("sha256").update(text.normalize("NFC")).digest("hex").slice(0, 16)}`;
const captures = (fake: FakeSupabase): Row[] =>
  fake.rpcCalls.filter((c) => c.fn === "capture_storefront_cart").map((c) => c.args);

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("NEXT_PUBLIC_ROOT_DOMAIN", "scheniders.test");
  vi.mocked(resolveStoreTenant).mockResolvedValue(tenant());
  vi.mocked(consumeRateLimit).mockResolvedValue(ALLOW);
});
afterEach(() => {
  vi.unstubAllEnvs();
});

describe("POST /api/cart/abandoned", () => {
  it("400s on an invalid body", async () => {
    const res = await POST(req({ phone: "x", items: [] }));
    expect(res.status).toBe(400);
    expect(resolveStoreTenant).not.toHaveBeenCalled();
  });

  it("no-ops (skipped) on an unmessageable phone", async () => {
    const fake = install();
    const res = await POST(req({ phone: "12345", items: [line] }));
    expect(res.status).toBe(200);
    expect((await res.json()).skipped).toBe("phone");
    expect(captures(fake)).toEqual([]);
  });

  it("files the capture under the store the host names, never the body's tenant_id", async () => {
    const fake = install();
    const res = await POST(
      req({ tenant_id: OTHER_TENANT_ID, phone: "+964 770 123 4567", items: [line] }),
    );
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ success: true });
    expect(resolveStoreTenant).toHaveBeenCalledWith("shop");
    expect(captures(fake)).toHaveLength(1);
    expect(captures(fake)[0]).toMatchObject({ _tenant_id: TENANT_ID, _phone: "07701234567" });
    // One atomic write through the function, never a table write from here.
    expect(fake.writes).toEqual([]);
  });

  it("reads a path-based store from the same-origin page on the root domain", async () => {
    install();
    await POST(
      req(
        { phone: "07701234567", items: [line] },
        { host: "scheniders.test", referer: "https://scheniders.test/s/shop/products/x" },
      ),
    );
    expect(resolveStoreTenant).toHaveBeenCalledWith("shop");
  });

  it("400s when the request names no store", async () => {
    const fake = install();
    const res = await POST(req({ phone: "07701234567", items: [line] }, { host: "scheniders.test" }));
    expect(res.status).toBe(400);
    expect(resolveStoreTenant).not.toHaveBeenCalled();
    expect(captures(fake)).toEqual([]);
  });

  it("404s for an unknown store or one that is not live", async () => {
    const fake = install();
    vi.mocked(resolveStoreTenant).mockResolvedValueOnce(null);
    expect((await POST(req({ phone: "07701234567", items: [line] }))).status).toBe(404);
    vi.mocked(resolveStoreTenant).mockResolvedValueOnce(tenant({ status: "suspended" } as Partial<Tenant>));
    expect((await POST(req({ phone: "07701234567", items: [line] }))).status).toBe(404);
    expect(captures(fake)).toEqual([]);
  });

  // Order audit L7: the order went through and the half-filled cart of the same second was refused.
  it("keeps the cart of a paused shop", async () => {
    const fake = install();
    vi.mocked(resolveStoreTenant).mockResolvedValueOnce({ ...tenant(), status: "limited" } as unknown as Tenant);
    expect((await POST(req({ phone: "07701234567", items: [line] }))).status).toBe(200);
    expect(captures(fake)).toHaveLength(1);
  });

  it("captures nothing for the merchant's own draft-view session", async () => {
    const fake = install();
    vi.mocked(resolveStoreTenant).mockResolvedValueOnce(tenant({ is_draft_view: true }));
    const res = await POST(req({ phone: "07701234567", items: [line] }));
    expect((await res.json()).skipped).toBe("draft");
    expect(consumeRateLimit).not.toHaveBeenCalled();
    expect(captures(fake)).toEqual([]);
  });

  it("drops a line for another store's product (nothing left → no row)", async () => {
    const fake = install();
    const res = await POST(
      req({ phone: "07701234567", items: [{ product_id: OTHER_PRODUCT_ID, variant_id: null, quantity: 1 }] }),
    );
    expect((await res.json()).skipped).toBe("items");
    expect(captures(fake)).toEqual([]);
  });

  it("drops lines the checkout would refuse: a disabled variant, another product's variant, no variant for a product sold by variant", async () => {
    const fake = install();
    const res = await POST(
      req({
        phone: "07701234567",
        items: [
          { product_id: SIZED_PRODUCT_ID, variant_id: DISABLED_VARIANT_ID, quantity: 1 },
          { product_id: PRODUCT_ID, variant_id: VARIANT_ID, quantity: 1 },
          { product_id: SIZED_PRODUCT_ID, variant_id: null, quantity: 1 },
        ],
      }),
    );
    expect((await res.json()).skipped).toBe("items");
    expect(captures(fake)).toEqual([]);
  });

  it("prices and names every line from the catalogue, not the client", async () => {
    const fake = install();
    await POST(
      req({
        phone: "07701234567",
        items: [
          { ...line, price: 1, name: "fake" },
          { product_id: SIZED_PRODUCT_ID, variant_id: VARIANT_ID, quantity: 1 },
        ],
        governorate: "BG",
        locale: "ar",
      }),
    );
    expect(captures(fake)[0]).toMatchObject({
      _items: [
        { product_id: PRODUCT_ID, variant_id: null, name: "عطر", quantity: 2, price: 25000 },
        { product_id: SIZED_PRODUCT_ID, variant_id: VARIANT_ID, name: "قميص", quantity: 1, price: 30000 },
      ],
      _subtotal_iqd: 80000,
      _governorate: "BGD",
      _locale: "ar",
    });
  });

  it("passes the typed name and address, and the governorate's label as the city", async () => {
    const fake = install();
    await POST(
      req({
        phone: "07701234567",
        items: [line],
        governorate: "BG",
        customer_name: "  علي  ",
        address: " زيونة ",
      }),
    );
    expect(captures(fake)[0]).toMatchObject({
      _governorate: "BGD",
      _city: "بغداد",
      _customer_name: "علي",
      _address: "زيونة",
    });
  });

  it("omits a blank or oversized name and address instead of refusing the phone", async () => {
    const fake = install();
    const res = await POST(
      req({ phone: "07701234567", items: [line], customer_name: "   ", address: "x".repeat(301) }),
    );
    expect(res.status).toBe(200);
    const args = captures(fake)[0];
    expect(args).not.toHaveProperty("_customer_name");
    expect(args).not.toHaveProperty("_address");
    expect(args).not.toHaveProperty("_city");
  });

  it("keeps the first of a repeated product + variant line, so the subtotal is not inflated", async () => {
    const fake = install();
    await POST(req({ phone: "07701234567", items: [line, { ...line, quantity: 5 }] }));
    expect(captures(fake)[0]).toMatchObject({
      _items: [{ product_id: PRODUCT_ID, variant_id: null, name: "عطر", quantity: 2, price: 25000 }],
      _subtotal_iqd: 50000,
    });
  });

  it("accepts the cart checkout_form beacon body unchanged, as a capture without consent", async () => {
    // checkout_form.client.tsx still sends tenant_id, name, price and an
    // empty governorate while none is picked. All of those are ignored or
    // degraded, never trusted, and no consent is recorded. The empty
    // governorate is omitted, so it cannot wipe one an earlier capture
    // recorded (capture_storefront_cart keeps an open row's governorate).
    const fake = install();
    const res = await POST(
      req({
        tenant_id: OTHER_TENANT_ID,
        phone: "07701234567",
        items: [{ product_id: PRODUCT_ID, variant_id: null, name: "x", quantity: 1, price: 1 }],
        governorate: "",
        locale: "ar",
      }),
    );
    expect(res.status).toBe(200);
    const args = captures(fake)[0];
    expect(args).toMatchObject({ _tenant_id: TENANT_ID, _subtotal_iqd: 25000, _locale: "ar" });
    expect(args).not.toHaveProperty("_governorate");
    expect(args).not.toHaveProperty("_consent_text_version");
  });

  it("records consent as the version of the exact line shown", async () => {
    const fake = install();
    await POST(req({ phone: "07701234567", items: [line], consent_text: CONSENT }));
    expect(captures(fake)[0]._consent_text_version).toBe(consentVersion(CONSENT));
  });

  it("versions a padded consent line like the bare one, so the sweep's hash of the config line matches", async () => {
    const fake = install();
    await POST(req({ phone: "07701234567", items: [line], consent_text: `  ${CONSENT}\n` }));
    expect(captures(fake)[0]._consent_text_version).toBe(consentVersion(CONSENT));
  });

  it("stores only a supported locale and drops any other value without refusing the capture", async () => {
    const fake = install();
    const ok = await POST(req({ phone: "07701234567", items: [line], locale: "ku" }));
    const odd = await POST(req({ phone: "07701234568", items: [line], locale: "xx" }));
    expect(ok.status).toBe(200);
    expect(odd.status).toBe(200);
    const [first, second] = captures(fake);
    expect(first._locale).toBe("ku");
    expect(second).not.toHaveProperty("_locale");
  });

  it("asks the function to keep a recovery younger than the duplicate-order window, and says so when it did", async () => {
    const fake = install({ rpc: { capture_storefront_cart: () => ({ data: false, error: null }) } });
    const res = await POST(req({ phone: "07701234567", items: [line] }));
    expect(captures(fake)[0]._reopen_after_seconds).toBe(DUPLICATE_ORDER_WINDOW_MINUTES * 60);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ success: true, skipped: "recovered" });
  });

  it("rate-limits per IP and per (store, phone), failing closed, and writes nothing over the limit", async () => {
    const fake = install();
    vi.mocked(consumeRateLimit).mockImplementation(async (key) =>
      key.startsWith("cart-capture:phone:") ? DENY : ALLOW,
    );
    const res = await POST(req({ phone: "07701234567", items: [line] }));
    expect(res.status).toBe(429);
    expect(res.headers.get("Retry-After")).toBe("42");
    const calls = vi.mocked(consumeRateLimit).mock.calls;
    expect(calls.map((c) => c[0])).toEqual([
      "cart-capture:ip:1.2.3.4",
      `cart-capture:phone:${phoneKey(TENANT_ID, "07701234567")}`,
    ]);
    for (const c of calls) expect(c[3]).toBe("fail-closed");
    expect(captures(fake)).toEqual([]);
  });

  it("still applies the per-IP limit when the request carries no client address", async () => {
    const fake = install();
    vi.mocked(consumeRateLimit).mockImplementation(async (key) =>
      key === "cart-capture:ip:unknown" ? DENY : ALLOW,
    );
    const res = await POST(req({ phone: "07701234567", items: [line] }, {}, ["x-forwarded-for"]));
    expect(res.status).toBe(429);
    expect(captures(fake)).toEqual([]);
  });

  it("refuses with 429 when the limiter itself cannot answer", async () => {
    // The real consumeRateLimit's fail-closed answer for an outage.
    const fake = install();
    vi.mocked(consumeRateLimit).mockResolvedValue({ allowed: false, remaining: 0, retryAfterSeconds: 0 });
    const res = await POST(req({ phone: "07701234567", items: [line] }));
    expect(res.status).toBe(429);
    expect(res.headers.get("Retry-After")).toBe("1");
    expect(captures(fake)).toEqual([]);
  });

  it("500s, logged, when the catalogue cannot be read", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const fake = install({ failingTables: ["products"] });
    const res = await POST(req({ phone: "07701234567", items: [line] }));
    expect(res.status).toBe(500);
    expect(errorSpy).toHaveBeenCalled();
    expect(captures(fake)).toEqual([]);
    errorSpy.mockRestore();
  });

  it("500s, logged, when it cannot tell which products are sold by variant", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const fake = install({ failingTables: ["product_variants"] });
    const res = await POST(req({ phone: "07701234567", items: [line] }));
    expect(res.status).toBe(500);
    expect(errorSpy).toHaveBeenCalled();
    expect(captures(fake)).toEqual([]);
    errorSpy.mockRestore();
  });

  it("500s, logged, when the capture write fails", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    install({
      rpc: {
        capture_storefront_cart: () => ({ data: null, error: { message: "boom", code: "57014" } }),
      },
    });
    const res = await POST(req({ phone: "07701234567", items: [line] }));
    expect(res.status).toBe(500);
    expect(errorSpy).toHaveBeenCalledWith(
      "[cart-capture] write failed:",
      expect.objectContaining({ message: "boom" }),
    );
    errorSpy.mockRestore();
  });

  // A4: the cart may become an order, so it carries what the checkout would
  // have charged.
  it("prices a line at its quantity break and the shop's plain price offer", async () => {
    const fake = install({}, {
      tenants: [{ id: TENANT_ID, plan: "growth", status: "active" }],
      product_tiered_pricing: [
        { tenant_id: TENANT_ID, product_id: PRODUCT_ID, min_quantity: 2, max_quantity: null, price: 22000 },
      ],
      offers: [
        {
          id: "0ff00000-0000-4000-8000-000000000001",
          tenant_id: TENANT_ID,
          scope_kind: "products",
          product_ids: [SIZED_PRODUCT_ID],
          group_id: null,
          reward_kind: "percent",
          reward_value: 10,
          min_subtotal_iqd: null,
          min_pieces: null,
          governorates: null,
          is_active: true,
          combines: true, access: "auto", max_orders: null, once_per_phone: false, show_left: false,
          starts_at: null,
          ends_at: null,
          created_at: "2026-12-16T00:00:00Z",
        },
      ],
    });
    await POST(
      req({ phone: "07701234567", items: [line, { product_id: SIZED_PRODUCT_ID, variant_id: VARIANT_ID, quantity: 1 }] }),
    );
    expect(captures(fake)[0]).toMatchObject({
      _items: [{ price: 22000, quantity: 2 }, { price: 27000, quantity: 1 }],
      _subtotal_iqd: 71000,
    });
  });

  it("takes the shop's basket offer off, as the checkout does (R3-L4)", async () => {
    const basket = {
      id: "0ff00000-0000-4000-8000-000000000002", tenant_id: TENANT_ID, scope_kind: "store", product_ids: null, group_id: null,
      reward_kind: "percent", reward_value: 10, min_subtotal_iqd: 50000, min_pieces: null, governorates: null,
      is_active: true, combines: true, access: "auto", max_orders: null, once_per_phone: false, show_left: false,
      starts_at: null, ends_at: null, created_at: "2026-12-16T00:00:00Z",
    };
    const fake = install({}, { tenants: [{ id: TENANT_ID, plan: "growth", status: "active" }], offers: [basket] });
    await POST(req({ phone: "07701234567", items: [line] }));
    await POST(req({ phone: "07701234567", items: [{ ...line, quantity: 1 }] }));
    expect(captures(fake)).toMatchObject([
      { _items: [{ price: 25000, quantity: 2 }], _subtotal_iqd: 45000, _discount_iqd: 5000 },
      { _subtotal_iqd: 25000, _discount_iqd: 0 },
    ]);
  });

  it("names the browser, so a corrected number replaces the first one (R3-L3)", async () => {
    const fake = install();
    vi.mocked(currentVisitorKey).mockResolvedValueOnce("visitor-1");
    await POST(req({ phone: "07701234567", items: [line] }));
    await POST(req({ phone: "07701234567", items: [line] }));
    expect(captures(fake)[0]._visitor_key).toBe("visitor-1");
    expect(captures(fake)[1]).not.toHaveProperty("_visitor_key");
  });

  it("stores the governorate's delivery fee, and none while no governorate is known", async () => {
    const fake = install();
    vi.mocked(resolveStoreTenant).mockResolvedValue(
      tenant({
        store_config_v2: {
          commerce: { shipping: { default_rate: { fee_iqd: 5000 }, rates: { BA: { fee_iqd: 7000 } } } },
        },
      } as unknown as Partial<Tenant>),
    );
    await POST(req({ phone: "07701234567", items: [line], governorate: "BG" }));
    await POST(req({ phone: "07701234567", items: [line], governorate: "BA" }));
    await POST(req({ phone: "07701234567", items: [line] }));
    const [baghdad, basra, unknown] = captures(fake);
    expect(baghdad._delivery_fee_iqd).toBe(5000);
    expect(basra._delivery_fee_iqd).toBe(7000);
    expect(unknown).not.toHaveProperty("_delivery_fee_iqd");
  });

  it("500s when the offers cannot be read, rather than storing a price the shopper never saw", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const fake = install({ failingTables: ["offers"] });
    const res = await POST(req({ phone: "07701234567", items: [line] }));
    expect(res.status).toBe(500);
    expect(captures(fake)).toEqual([]);
    errorSpy.mockRestore();
  });
});
