import { describe, it, expect, vi, beforeEach } from "vitest";
import { createFakeSupabase, type Row } from "@/lib/testing/fake-supabase";

// No price test runs unless a test sets one (lib/price-tests).
vi.mock("@/lib/price-tests", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/price-tests")>()),
  runningPriceTests: vi.fn(async () => []),
  runningPriceTestsFresh: vi.fn(async () => []),
  currentVisitorKey: vi.fn(async () => undefined),
}));
// The browser carries no code (lib/offer-key).
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }) }));
vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServiceClient: vi.fn(),
}));
vi.mock("@/lib/order-confirmation-queue", () => ({ queueOrderConfirmation: vi.fn() }));

import { GET, POST } from "./route";
import { createSupabaseServiceClient } from "@/lib/supabase/server";
import { queueOrderConfirmation } from "@/lib/order-confirmation-queue";
import { signUpsellProof, UPSELL_WINDOW_MS } from "@/lib/order-upsell-proof";

// =====================================================================
// The upsell grows an order that real money will be collected for, so
// these tests are about who may grow it, when, and at what price.
// =====================================================================

const SECRET = "test-service-role-key-for-hmac-derivation";
const TENANT = "f1e2d3c4-b5a6-4789-8f12-cd34ef567890";
const OTHER_TENANT = "0e0e0e0e-b5a6-4789-8f12-cd34ef567890";
const ORDER = "11111111-1111-4111-8111-111111111111";
const OTHER_ORDER = "22222222-2222-4222-8222-222222222222";
const PARENT = "a1b2c3d4-e5f6-4789-ab12-cd34ef567890";
const ADDON = "b1b2c3d4-e5f6-4789-ab12-cd34ef567890";
const BUMP = "e1b2c3d4-e5f6-4789-ab12-cd34ef567890";

const parentLine = { product_id: PARENT, variant_id: null, name: "X", variant_name: null, price: 30000, quantity: 1 };

function order(over: Row = {}): Row {
  return {
    id: ORDER,
    tenant_id: TENANT,
    status: "new",
    items: [parentLine],
    price: 30000,
    delivery_fee: 5000,
    discount_amount: 0,
    governorate_code: "BG",
    created_at: new Date().toISOString(),
    version: 3,
    deleted_at: null,
    ...over,
  };
}

function tables(over: Record<string, Row[]> = {}): Record<string, Row[]> {
  return {
    orders: [order()],
    tenants: [
      {
        id: TENANT,
        status: "active",
        plan: "growth",
        restrictions: null,
        store_config_v2: { commerce: { shipping: { default_rate: { fee_iqd: 5000, free_threshold_iqd: 60000 } } } },
      },
    ],
    product_order_bumps: [
      {
        id: BUMP,
        tenant_id: TENANT,
        product_id: PARENT,
        bump_product_id: ADDON,
        discount_percentage: 20,
        fixed_price: null,
        headline: null,
        description: null,
        is_active: true,
        display_order: 0,
      },
    ],
    products: [
      {
        id: ADDON,
        tenant_id: TENANT,
        name: "Addon",
        short_name: null,
        image_url: null,
        price: 10000,
        website_price: null,
        status: "active",
        is_visible: true,
        is_archived: false,
        is_supply: false,
        stock_quantity: 5,
        reserved_quantity: 0,
      },
    ],
    product_tiered_pricing: [],
    ...over,
  };
}

const APPEND_RPC = "post_purchase_append_line";

/**
 * The store with post_purchase_append_line (migration 20261206193926) done
 * as the SQL does it: the line lands only on the order id, tenant and
 * version read, while the order is still `new` and not deleted, and the
 * version moves on (the orders BEFORE UPDATE trigger). `beforeAppend` lets
 * a test change the order between the route's read and this write.
 */
function install(t: Record<string, Row[]>, beforeAppend?: (t: Record<string, Row[]>) => void) {
  const fake = createFakeSupabase(t, {
    rpc: {
      [APPEND_RPC]: (a) => {
        beforeAppend?.(t);
        const o = (t.orders ?? []).find(
          (r) =>
            r.id === a._order_id &&
            r.tenant_id === a._tenant_id &&
            r.version === a._version &&
            r.status === "new" &&
            r.deleted_at == null,
        ) as (Row & { items: Row[]; version: number }) | undefined;
        if (!o) return { data: [], error: null };
        o.items = [...o.items, a._line as Row];
        o.price = a._price;
        o.delivery_fee = a._delivery_fee;
        o.version += 1;
        return { data: [{ price: o.price, delivery_fee: o.delivery_fee }], error: null };
      },
    },
  });
  vi.mocked(createSupabaseServiceClient).mockReturnValue(fake.client);
  return fake;
}

/** Every write the route made to the order or the store: table updates and
 *  inserts, and appends. The offer counts (offer_events) are read apart. */
const writesOf = (fake: ReturnType<typeof install>) => [
  ...fake.writes.filter((w) => w.table !== "offer_events"),
  ...fake.rpcCalls,
];
/** The offer counts the route wrote, as [placement, event, offer id]. */
const eventsOf = (fake: ReturnType<typeof install>) =>
  (fake.tables.offer_events ?? []).map((e) => [e.placement, e.event, e.offer_id]);
const appendsOf = (fake: ReturnType<typeof install>) => fake.rpcCalls.filter((c) => c.fn === APPEND_RPC);

const proofFor = (orderId = ORDER, tenantId = TENANT, nowMs = Date.now()) =>
  signUpsellProof({ tenantId, orderId }, SECRET, nowMs);

const ctx = (id = ORDER) => ({ params: Promise.resolve({ id }) });
const getReq = (proof: string | null, id = ORDER) =>
  new Request(`http://x/api/checkout/orders/${id}/upsell`, {
    headers: proof ? { "x-upsell-proof": proof } : {},
  });
const postReq = (body: unknown, proof: string | null, id = ORDER) =>
  new Request(`http://x/api/checkout/orders/${id}/upsell`, {
    method: "POST",
    headers: { "content-type": "application/json", ...(proof ? { "x-upsell-proof": proof } : {}) },
    body: JSON.stringify(body),
  });

const storedOrder = (fake: ReturnType<typeof install>) =>
  fake.tables.orders.find((o) => o.id === ORDER) as Row & { items: Row[]; price: number; delivery_fee: number };

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", SECRET);
});

describe("who may see or accept an offer", () => {
  it("lists the add-ons of what was ordered for the browser holding the proof", async () => {
    install(tables());
    const res = await GET(getReq(proofFor()), ctx());
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.offers).toEqual([
      expect.objectContaining({ product_id: ADDON, base_price: 10000, offer_price: 8000 }),
    ]);
  });

  it.each([
    ["no proof", null],
    ["a forged proof", "v1.e30.AAAA"],
    ["a proof for a different order", proofFor(OTHER_ORDER)],
    ["a proof signed with another key", signUpsellProof({ tenantId: TENANT, orderId: ORDER }, "other-key")],
    ["an expired proof", proofFor(ORDER, TENANT, Date.now() - UPSELL_WINDOW_MS - 1000)],
  ])("is the same 404 with %s, and the order is untouched", async (_label, proof) => {
    const fake = install(tables());
    expect((await GET(getReq(proof), ctx())).status).toBe(404);
    expect((await POST(postReq({ product_id: ADDON }, proof), ctx())).status).toBe(404);
    expect(writesOf(fake)).toEqual([]);
  });

  it("takes the tenant from the proof, so a proof for another store finds nothing", async () => {
    const fake = install(tables());
    const res = await POST(postReq({ product_id: ADDON }, proofFor(ORDER, OTHER_TENANT)), ctx());
    expect(res.status).toBe(404);
    expect(writesOf(fake)).toEqual([]);
  });

  it("is off entirely when the server has no key to verify with", async () => {
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "");
    const fake = install(tables());
    expect((await POST(postReq({ product_id: ADDON }, proofFor()), ctx())).status).toBe(404);
    expect(writesOf(fake)).toEqual([]);
  });
});

describe("when an order can still grow", () => {
  it.each([
    ["ops have confirmed it", { status: "confirmed" }],
    ["it is pending checkout", { status: "pending_checkout" }],
    ["it is older than the window", { created_at: new Date(Date.now() - UPSELL_WINDOW_MS - 60_000).toISOString() }],
    ["it was deleted", { deleted_at: new Date().toISOString() }],
  ])("not when %s", async (_label, over) => {
    const fake = install(tables({ orders: [order(over)] }));
    expect((await GET(getReq(proofFor()), ctx())).status).toBe(404);
    expect((await POST(postReq({ product_id: ADDON }, proofFor()), ctx())).status).toBe(404);
    expect(writesOf(fake)).toEqual([]);
  });

  it("not when an admin has paused the store", async () => {
    const t = tables();
    t.tenants[0].status = "limited";
    t.tenants[0].restrictions = { blocks: { new_orders: true } };
    const fake = install(t);
    expect((await POST(postReq({ product_id: ADDON }, proofFor()), ctx())).status).toBe(404);
    expect(writesOf(fake)).toEqual([]);
  });
});

describe("what lands on the order", () => {
  it("appends one line at the server-derived price and returns what the courier will collect", async () => {
    const fake = install(tables());
    const res = await POST(postReq({ product_id: ADDON, price: 1 }, proofFor()), ctx());
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ success: true, offer_price: 8000, total: 38000 + 5000, delivery_fee: 5000 });
    const stored = storedOrder(fake);
    expect(stored.items).toEqual([parentLine, expect.objectContaining({ product_id: ADDON, price: 8000, quantity: 1 })]);
    expect(stored.price).toBe(38000);
    expect(stored.version).toBe(4);
  });

  it("re-prices delivery with the shared engine when the add-on clears the free threshold", async () => {
    // 55,000 + 8,000 = 63,000 ≥ the 60,000 free-delivery threshold.
    const fake = install(tables({ orders: [order({ price: 55000, items: [{ ...parentLine, price: 55000 }] })] }));
    const res = await POST(postReq({ product_id: ADDON }, proofFor()), ctx());
    expect(await res.json()).toMatchObject({ success: true, total: 63000 });
    expect(storedOrder(fake).delivery_fee).toBe(0);
  });

  it("applies the shop's delivery offer, as the checkout would for the same basket (audit OR-15)", async () => {
    const freeFrom50 = {
      id: "0f000000-0000-4000-8000-000000000003", tenant_id: TENANT, scope_kind: "store", group_id: null, product_ids: null,
      min_subtotal_iqd: 50000, min_pieces: null, governorates: null, reward_kind: "free_delivery", reward_value: null,
      is_active: true, access: "auto", max_orders: null, once_per_phone: false, show_left: false, combines: true, starts_at: null, ends_at: null, created_at: "2026-12-16T00:00:00Z",
    };
    // 45,000 pays 5,000 delivery; the add-on's 8,000 takes it past 50,000.
    const store = () => tables({ offers: [freeFrom50], orders: [order({ price: 45000, items: [{ ...parentLine, price: 45000 }] })] });
    install(store());
    const listed = await (await GET(getReq(proofFor()), ctx())).json();
    expect(listed.offers[0].total_if_added).toBe(53000);

    const fake = install(store());
    const res = await POST(postReq({ product_id: ADDON }, proofFor()), ctx());
    expect(await res.json()).toMatchObject({ success: true, total: 53000, delivery_fee: 0 });
    expect(storedOrder(fake).delivery_fee).toBe(0);
  });

  it("leaves a delivery fee the merchant set by hand alone", async () => {
    const fake = install(tables({ orders: [order({ price: 55000, delivery_fee: 2500, items: [{ ...parentLine, price: 55000 }] })] }));
    await POST(postReq({ product_id: ADDON }, proofFor()), ctx());
    expect(storedOrder(fake).delivery_fee).toBe(2500);
  });

  it("keeps the order's discount in the total it reports", async () => {
    // `price` is stored net: 30,000 of lines less a 3,000 discount.
    const fake = install(tables({ orders: [order({ price: 27000, discount_amount: 3000 })] }));
    const res = await POST(postReq({ product_id: ADDON }, proofFor()), ctx());
    expect(await res.json()).toMatchObject({ total: 38000 - 3000 + 5000 });
    expect(storedOrder(fake).price).toBe(27000 + 8000);
    expect(storedOrder(fake).discount_amount).toBe(3000);
  });

  it("P2-1: a fully discounted order adds the add-on at its offer price, never below delivery", async () => {
    install(tables({ orders: [order({ price: 0, discount_amount: 30000, delivery_fee: 5000 })] }));
    const res = await POST(postReq({ product_id: ADDON }, proofFor()), ctx());
    expect(await res.json()).toMatchObject({ success: true, total: 8000 + 5000 });
  });

  it("re-prices delivery on the line subtotal before the discount, as the checkout does", async () => {
    // Lines 55,000 + 8,000 = 63,000 clear the 60,000 threshold, although the
    // net price (50,000 + 8,000) does not.
    const fake = install(
      tables({ orders: [order({ price: 50000, discount_amount: 5000, items: [{ ...parentLine, price: 55000 }] })] }),
    );
    const res = await POST(postReq({ product_id: ADDON }, proofFor()), ctx());
    expect(storedOrder(fake).delivery_fee).toBe(0);
    expect(await res.json()).toMatchObject({ success: true, total: 58000 });
  });

  it("applies the discount to the add-on's own one-unit tier, like the checkout bump", async () => {
    install(
      tables({
        product_tiered_pricing: [
          { tenant_id: TENANT, product_id: ADDON, min_quantity: 1, max_quantity: null, price: 9000 },
          { tenant_id: OTHER_TENANT, product_id: ADDON, min_quantity: 1, max_quantity: null, price: 1 },
        ],
      }),
    );
    const res = await POST(postReq({ product_id: ADDON }, proofFor()), ctx());
    expect(await res.json()).toMatchObject({ offer_price: 7200 });
  });

  it("is idempotent: a second accept reports the order without appending again", async () => {
    const fake = install(tables());
    await POST(postReq({ product_id: ADDON }, proofFor()), ctx());
    const again = await POST(postReq({ product_id: ADDON }, proofFor()), ctx());
    expect(again.status).toBe(200);
    expect(await again.json()).toMatchObject({ success: true, already_added: true, total: 43000 });
    expect(storedOrder(fake).items).toHaveLength(2);
    expect(appendsOf(fake)).toHaveLength(1);
    // The second accept never reached the write: the first one's line was found.
    expect(storedOrder(fake).version).toBe(4);
  });

  it("writes nothing over a change made between its read and its write", async () => {
    // Ops edit the order mid-request (the trigger bumps its version), so the
    // optimistic update matches no row.
    const fake = install(tables(), (t) => {
      t.orders[0].version = 99;
    });
    const res = await POST(postReq({ product_id: ADDON }, proofFor()), ctx());
    expect(res.status).toBe(409);
    const stored = fake.tables.orders[0] as Row & { items: Row[] };
    expect(stored.items).toHaveLength(1);
    expect(stored.price).toBe(30000);
  });

  it("treats losing a race to its own double submit as success, appending once", async () => {
    // The first request's write lands between this one's read and write.
    let raced = false;
    const fake = install(tables(), (t) => {
      if (raced) return;
      raced = true;
      const o = t.orders[0] as Row & { items: Row[]; version: number };
      o.items = [...o.items, { product_id: ADDON, variant_id: null, name: "Addon", variant_name: null, price: 8000, quantity: 1, added_after_order: "post_purchase_bump" }];
      o.price = 38000;
      o.version += 1;
    });
    const res = await POST(postReq({ product_id: ADDON }, proofFor()), ctx());
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ success: true, already_added: true, total: 43000 });
    expect((fake.tables.orders[0] as Row & { items: Row[] }).items).toHaveLength(2);
  });

  it("refuses a product nobody offered", async () => {
    const fake = install(tables());
    const res = await POST(postReq({ product_id: "c1b2c3d4-e5f6-4789-ab12-cd34ef567890" }, proofFor()), ctx());
    expect(res.status).toBe(409);
    expect(writesOf(fake)).toEqual([]);
  });

  it("never duplicates something already on the order", async () => {
    const fake = install(tables());
    const res = await POST(postReq({ product_id: PARENT }, proofFor()), ctx());
    expect(await res.json()).toMatchObject({ success: true, already_added: true });
    expect(writesOf(fake)).toEqual([]);
  });

  it.each([
    ["Draft", { status: "draft" }],
    ["marked out of stock", { storefront_sold_out: true }],
    ["hidden", { is_visible: false }],
    ["a supply item", { is_supply: true }],
    ["another tenant's", { tenant_id: OTHER_TENANT }],
  ])("never offers or appends an add-on that is %s", async (_label, over) => {
    const t = tables();
    Object.assign(t.products[0], over);
    const fake = install(t);
    expect((await (await GET(getReq(proofFor()), ctx())).json()).offers).toEqual([]);
    expect((await POST(postReq({ product_id: ADDON }, proofFor()), ctx())).status).toBe(409);
    expect(writesOf(fake)).toEqual([]);
  });

  it("never appends a variant-less line for a product sold by variant", async () => {
    const fake = install(tables({ product_variants: [{ id: "v1", tenant_id: TENANT, product_id: ADDON, price: 12000 }] }));
    expect((await (await GET(getReq(proofFor()), ctx())).json()).offers).toEqual([]);
    expect((await POST(postReq({ product_id: ADDON }, proofFor()), ctx())).status).toBe(409);
    expect(writesOf(fake)).toEqual([]);
  });

  it("does not chain: an accepted add-on does not unlock its own add-ons", async () => {
    const NEXT = "d1b2c3d4-e5f6-4789-ab12-cd34ef567890";
    const t = tables({
      orders: [order({ items: [parentLine, { ...parentLine, product_id: ADDON, price: 8000 }] })],
    });
    t.product_order_bumps.push({ ...t.product_order_bumps[0], product_id: ADDON, bump_product_id: NEXT });
    t.products.push({ ...t.products[0], id: NEXT });
    const fake = install(t);
    expect((await POST(postReq({ product_id: NEXT }, proofFor()), ctx())).status).toBe(409);
    expect(writesOf(fake)).toEqual([]);
  });

  it("P2-4: a free gift line is never the parent of an upsell", async () => {
    // The order's only bump-eligible line is the zero-price gift the checkout
    // added; it was never bought, so it earns no discounted add-on.
    const GIFT = "e2b2c3d4-e5f6-4789-ab12-cd34ef567890";
    const t = tables({
      orders: [order({ items: [{ ...parentLine, product_id: "f0b2c3d4-e5f6-4789-ab12-cd34ef567890" }, { ...parentLine, product_id: GIFT, price: 0 }] })],
    });
    t.product_order_bumps[0].product_id = GIFT;
    const fake = install(t);
    expect((await (await GET(getReq(proofFor()), ctx())).json()).offers).toEqual([]);
    expect((await POST(postReq({ product_id: ADDON }, proofFor()), ctx())).status).toBe(409);
    expect(writesOf(fake)).toEqual([]);
  });

  it("ignores another tenant's offer for the same product ids", async () => {
    const t = tables();
    t.product_order_bumps[0].tenant_id = OTHER_TENANT;
    const fake = install(t);
    expect((await POST(postReq({ product_id: ADDON }, proofFor()), ctx())).status).toBe(409);
    expect(writesOf(fake)).toEqual([]);
  });

  it("keeps stored lines it does not understand instead of dropping them", async () => {
    const odd = { product_id: PARENT, legacy: true };
    const fake = install(tables({ orders: [order({ items: [parentLine, odd] })] }));
    await POST(postReq({ product_id: ADDON }, proofFor()), ctx());
    expect(storedOrder(fake).items.slice(0, 2)).toEqual([parentLine, odd]);
  });

  it("allows one add-on per order: once one landed, nothing more is offered or appended", async () => {
    // An order whose add-on already landed, with an offer still eligible on
    // its own terms (the parent line is there, the add-on product is not).
    const OTHER_ADDON = "d1b2c3d4-e5f6-4789-ab12-cd34ef567890";
    const t = tables({
      orders: [
        order({
          items: [parentLine, { ...parentLine, product_id: OTHER_ADDON, price: 8000, added_after_order: "post_purchase_bump" }],
        }),
      ],
    });
    const fake = install(t);
    expect((await (await GET(getReq(proofFor()), ctx())).json()).offers).toEqual([]);
    const res = await POST(postReq({ product_id: ADDON }, proofFor()), ctx());
    expect(res.status).toBe(409);
    expect(writesOf(fake)).toEqual([]);
  });

  it("snapshots the add-on like a checkout line and marks where it came from", async () => {
    const t = tables();
    Object.assign(t.products[0], { image_url: "https://x/addon.png", tag_color: "#123456" });
    const fake = install(t);
    await POST(postReq({ product_id: ADDON }, proofFor()), ctx());
    expect(storedOrder(fake).items.at(-1)).toEqual({
      product_id: ADDON,
      variant_id: null,
      name: "Addon",
      variant_name: null,
      price: 8000,
      quantity: 1,
      image_url: "https://x/addon.png",
      tag_color: "#123456",
      added_after_order: "post_purchase_bump",
      offer: { source: "bump", id: BUMP, placement: "after_order", name: null },
    });
  });

  it("answers 503 and changes nothing when the append fails, so the shopper can retry", async () => {
    const fake = createFakeSupabase(tables(), {
      rpc: { [APPEND_RPC]: () => ({ data: null, error: { message: "connection reset" } }) },
    });
    vi.mocked(createSupabaseServiceClient).mockReturnValue(fake.client);
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const res = await POST(postReq({ product_id: ADDON }, proofFor()), ctx());
    expect(res.status).toBe(503);
    expect((fake.tables.orders[0] as Row & { items: Row[] }).items).toHaveLength(1);
    expect(queueOrderConfirmation).not.toHaveBeenCalled();
    error.mockRestore();
  });

  it("rejects malformed input before touching the database", async () => {
    const res = await POST(postReq({ product_id: "nope" }, proofFor()), ctx());
    expect(res.status).toBe(400);
    expect(createSupabaseServiceClient).not.toHaveBeenCalled();
  });
});

describe("fixed-price deals", () => {
  const DEAL_PRODUCT = "c1b2c3d4-e5f6-4789-ab12-cd34ef567890";
  const NOTES_DEF = "d1b2c3d4-e5f6-4789-ab12-cd34ef567890";
  const dealProduct: Row = {
    id: DEAL_PRODUCT,
    tenant_id: TENANT,
    name: "Envoy long name",
    short_name: "Envoy",
    image_url: "https://x/envoy.png",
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
  const dealRow = (over: Row = {}): Row => ({
    id: "deal-1",
    tenant_id: TENANT,
    offer_product_id: DEAL_PRODUCT,
    trigger_product_ids: [PARENT],
    offer_price: 19000,
    window_minutes: 10,
    is_active: true,
    display_order: 0,
    ...over,
  });
  const withDeal = (over: Record<string, Row[]> = {}) => {
    const base = tables();
    return tables({
      products: [...base.products, dealProduct],
      post_purchase_offers: [dealRow()],
      product_attribute_defs: [
        {
          id: NOTES_DEF,
          tenant_id: TENANT,
          key: "notes",
          name_i18n: { ar: "هرم الروائح" },
          kind: "group_list",
          options: null,
          group_keys: [{ key: "top", label_i18n: { ar: "المقدمة" } }],
          range_min: null,
          range_max: null,
          unit_i18n: null,
          is_filterable: false,
          is_comparable: false,
          display_order: 0,
        },
      ],
      product_attribute_values: [
        { tenant_id: TENANT, product_id: DEAL_PRODUCT, attribute_def_id: NOTES_DEF, value: { top: ["نعناع"] } },
      ],
      ...over,
    });
  };

  it("offers the deal first, at its fixed price, with a closing time that never moves", async () => {
    const created = new Date(Date.now() - 2 * 60_000).toISOString();
    install(withDeal({ orders: [order({ created_at: created })] }));
    const body = await (await GET(getReq(proofFor()), ctx())).json();
    expect(body.offers.map((o: Row) => [o.kind, o.product_id])).toEqual([
      ["deal", DEAL_PRODUCT],
      ["bump", ADDON],
    ]);
    const [deal] = body.offers;
    expect(deal).toMatchObject({
      name: "Envoy",
      base_price: 24000,
      offer_price: 19000,
      compare_at_price: 42000,
      expires_at: new Date(Date.parse(created) + 10 * 60_000).toISOString(),
      // 30,000 + 19,000 = 49,000, under the 60,000 free-delivery line.
      total_if_added: 30000 + 19000 + 5000,
    });
    expect(deal.attributes).toEqual([expect.objectContaining({ kind: "group_list", value: { top: ["نعناع"] } })]);
  });

  it("offers nothing from a deal past its end date", async () => {
    install(withDeal({ post_purchase_offers: [dealRow({ ends_at: new Date(Date.now() - 60_000).toISOString() })] }));
    const body = await (await GET(getReq(proofFor()), ctx())).json();
    expect(body.offers.map((o: Row) => o.kind)).toEqual(["bump"]);
  });

  it("closes the deal at the clock the checkout held, when the merchant made it longer since", async () => {
    const created = new Date(Date.now() - 2 * 60_000).toISOString();
    install(
      withDeal({
        orders: [order({ created_at: created, offer_window_minutes: 10 })],
        post_purchase_offers: [dealRow({ window_minutes: 15 })],
      }),
    );
    const [deal] = (await (await GET(getReq(proofFor()), ctx())).json()).offers;
    expect(deal.expires_at).toBe(new Date(Date.parse(created) + 10 * 60_000).toISOString());
  });

  it("closes the deal sooner when the merchant made the clock shorter since", async () => {
    const created = new Date(Date.now() - 6 * 60_000).toISOString();
    install(
      withDeal({
        orders: [order({ created_at: created, offer_window_minutes: 10 })],
        post_purchase_offers: [dealRow({ window_minutes: 5 })],
      }),
    );
    const body = await (await GET(getReq(proofFor()), ctx())).json();
    expect(body.offers.map((o: Row) => o.kind)).toEqual(["bump"]);
  });

  it("adds the deal to the order at the fixed price", async () => {
    const fake = install(withDeal());
    const res = await POST(postReq({ product_id: DEAL_PRODUCT }, proofFor()), ctx());
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ success: true, offer_price: 19000, total: 54000 });
    const stored = storedOrder(fake);
    expect(stored.items.at(-1)).toMatchObject({ product_id: DEAL_PRODUCT, price: 19000, quantity: 1, name: "Envoy" });
    expect(stored.price).toBe(49000);
  });

  it("marks the deal line, and confirms the order on WhatsApp right after the yes", async () => {
    const fake = install(withDeal());
    await POST(postReq({ product_id: DEAL_PRODUCT }, proofFor()), ctx());
    expect(storedOrder(fake).items.at(-1)).toMatchObject({
      added_after_order: "post_purchase_deal",
      image_url: "https://x/envoy.png",
    });
    expect(queueOrderConfirmation).toHaveBeenCalledWith(
      { id: ORDER, tenantId: TENANT },
      { holdSeconds: 0, dealSettled: true },
    );
  });

  it("an accepted deal opens no further offer of its own", async () => {
    // Envoy is now on the order; a bump or deal triggered by Envoy, or the
    // parent's own bump, must not follow it.
    const t = withDeal({
      orders: [order({ items: [parentLine, { ...parentLine, product_id: DEAL_PRODUCT, price: 19000, added_after_order: "post_purchase_deal" }] })],
    });
    t.product_order_bumps.push({ ...t.product_order_bumps[0], product_id: DEAL_PRODUCT });
    const fake = install(t);
    expect((await (await GET(getReq(proofFor()), ctx())).json()).offers).toEqual([]);
    expect((await POST(postReq({ product_id: ADDON }, proofFor()), ctx())).status).toBe(409);
    expect(writesOf(fake)).toEqual([]);
  });

  it("a final no confirms the order now, and changes nothing on it", async () => {
    const fake = install(withDeal());
    const res = await POST(postReq({ declined: true }, proofFor()), ctx());
    expect(res.status).toBe(200);
    expect(writesOf(fake)).toEqual([]);
    expect(queueOrderConfirmation).toHaveBeenCalledWith(
      { id: ORDER, tenantId: TENANT },
      { holdSeconds: 0, dealSettled: true },
    );
  });

  it("a no without the order's proof sends nothing", async () => {
    install(withDeal());
    const res = await POST(postReq({ declined: true }, proofFor(ORDER, OTHER_TENANT)), ctx());
    expect(res.status).toBe(404);
    expect(queueOrderConfirmation).not.toHaveBeenCalled();
  });

  it("is gone once its clock reaches zero, and cannot be accepted", async () => {
    const created = new Date(Date.now() - 10 * 60_000 - 1000).toISOString();
    const fake = install(withDeal({ orders: [order({ created_at: created })] }));
    const body = await (await GET(getReq(proofFor()), ctx())).json();
    expect(body.offers.map((o: Row) => o.kind)).toEqual(["bump"]);
    expect((await POST(postReq({ product_id: DEAL_PRODUCT }, proofFor()), ctx())).status).toBe(409);
    expect(writesOf(fake)).toEqual([]);
  });

  it("is not offered after an order without a trigger product", async () => {
    install(withDeal({ post_purchase_offers: [dealRow({ trigger_product_ids: [OTHER_TENANT] })] }));
    const body = await (await GET(getReq(proofFor()), ctx())).json();
    expect(body.offers.map((o: Row) => o.kind)).toEqual(["bump"]);
  });

  it("is never offered at or above the price anyone pays today", async () => {
    install(withDeal({ post_purchase_offers: [dealRow({ offer_price: 24000 })] }));
    const body = await (await GET(getReq(proofFor()), ctx())).json();
    expect(body.offers.map((o: Row) => o.kind)).toEqual(["bump"]);
  });

  it("ignores another shop's deal", async () => {
    install(withDeal({ post_purchase_offers: [dealRow({ tenant_id: OTHER_TENANT })] }));
    const body = await (await GET(getReq(proofFor()), ctx())).json();
    expect(body.offers.map((o: Row) => o.kind)).toEqual(["bump"]);
  });

  it("is triggered by a product in one of its categories", async () => {
    const CAT = "f9b2c3d4-e5f6-4789-ab12-cd34ef567890";
    const t = withDeal({ post_purchase_offers: [dealRow({ trigger_product_ids: [], trigger_category_ids: [CAT] })] });
    t.products.push({ id: PARENT, tenant_id: TENANT, category_id: null });
    t.product_categories = [{ tenant_id: TENANT, product_id: PARENT, category_id: CAT }];
    install(t);
    const body = await (await GET(getReq(proofFor()), ctx())).json();
    expect(body.offers.map((o: Row) => o.kind)).toEqual(["deal", "bump"]);
  });

  it("counts the first offer the page opens on as shown, once", async () => {
    const fake = install(withDeal());
    await GET(getReq(proofFor()), ctx());
    await GET(getReq(proofFor()), ctx());
    expect(eventsOf(fake)).toEqual([["after_order", "shown", "deal-1"]]);
  });

  it("carries the merchant's name, look and words for the offer", async () => {
    install(withDeal({ post_purchase_offers: [dealRow({ name: "Envoy after Fusion", look: "story", copy: { accept_label_i18n: { ar: "ضيفه لطلبي" }, junk: 1 } })] }));
    const [deal] = (await (await GET(getReq(proofFor()), ctx())).json()).offers;
    expect(deal).toMatchObject({ offer_id: "deal-1", offer_name: "Envoy after Fusion", look: "story" });
    expect(deal.copy).toEqual({ accept_label_i18n: { ar: "ضيفه لطلبي" } });
  });

  it("marks the line with the offer it came from, and counts the yes", async () => {
    const fake = install(withDeal({ post_purchase_offers: [dealRow({ name: "Envoy after Fusion" })] }));
    await POST(postReq({ product_id: DEAL_PRODUCT }, proofFor()), ctx());
    expect(storedOrder(fake).items.at(-1)).toMatchObject({
      offer: { source: "deal", id: "deal-1", placement: "after_order", name: "Envoy after Fusion" },
    });
    expect(eventsOf(fake)).toEqual([["after_order", "taken", "deal-1"]]);
  });

  describe("last chance", () => {
    const withLast = (over: Row = {}) =>
      withDeal({
        post_purchase_offers: [dealRow({ last_chance_product_id: DEAL_PRODUCT, last_chance_price: 17000, ...over })],
      });

    it("comes with the deal, priced for this order", async () => {
      install(withLast());
      const [deal] = (await (await GET(getReq(proofFor()), ctx())).json()).offers;
      expect(deal.last_chance).toMatchObject({
        product_id: DEAL_PRODUCT,
        offer_price: 17000,
        base_price: 24000,
        total_if_added: 30000 + 17000 + 5000,
      });
    });

    it("is dropped when its price is not below today's, while the deal stays", async () => {
      install(withLast({ last_chance_price: 24000 }));
      const [deal] = (await (await GET(getReq(proofFor()), ctx())).json()).offers;
      expect(deal.kind).toBe("deal");
      expect(deal.last_chance).toBeNull();
    });

    it("cannot be taken before the main offer's no", async () => {
      const fake = install(withLast());
      const res = await POST(postReq({ product_id: DEAL_PRODUCT, placement: "last_chance" }, proofFor()), ctx());
      expect(res.status).toBe(409);
      expect(writesOf(fake)).toEqual([]);
    });

    it("opens after the main no, keeps the order open, and sells at its own price", async () => {
      const fake = install(withLast());
      const no = await POST(postReq({ declined: true, step: "main" }, proofFor()), ctx());
      expect(await no.json()).toEqual({ success: true, last_chance: true });
      // The step goes on: the WhatsApp confirmation still waits.
      expect(queueOrderConfirmation).not.toHaveBeenCalled();

      const yes = await POST(postReq({ product_id: DEAL_PRODUCT, placement: "last_chance" }, proofFor()), ctx());
      expect(yes.status).toBe(200);
      expect(storedOrder(fake).items.at(-1)).toMatchObject({
        product_id: DEAL_PRODUCT,
        price: 17000,
        offer: { source: "deal", id: "deal-1", placement: "last_chance" },
      });
      expect(queueOrderConfirmation).toHaveBeenCalledWith(
        { id: ORDER, tenantId: TENANT },
        { holdSeconds: 0, dealSettled: true },
      );
      expect(eventsOf(fake)).toEqual([
        ["after_order", "declined", "deal-1"],
        ["last_chance", "shown", "deal-1"],
        ["last_chance", "taken", "deal-1"],
      ]);
    });

    it("a no to the last chance ends the step and is counted against it", async () => {
      const fake = install(withLast());
      await POST(postReq({ declined: true, step: "main" }, proofFor()), ctx());
      await POST(postReq({ declined: true }, proofFor()), ctx());
      expect(queueOrderConfirmation).toHaveBeenCalledTimes(1);
      expect(eventsOf(fake)).toContainEqual(["last_chance", "declined", "deal-1"]);
      expect(writesOf(fake)).toEqual([]);
    });

    it("without one, the main no is the final no", async () => {
      install(withDeal());
      const res = await POST(postReq({ declined: true, step: "main" }, proofFor()), ctx());
      expect(await res.json()).toEqual({ success: true });
      expect(queueOrderConfirmation).toHaveBeenCalledTimes(1);
    });
  });
});

describe("which shops and orders get offers", () => {
  const tenantWith = (over: Row) => {
    const t = tables();
    Object.assign(t.tenants[0], over);
    return t;
  };

  it.each([
    ["the 9,000 plan", { plan: "starter" }],
    ["no plan on file", { plan: null }],
  ])("offers nothing on %s, and accepts nothing", async (_label, over) => {
    const fake = install(tenantWith(over));
    expect((await (await GET(getReq(proofFor()), ctx())).json()).offers).toEqual([]);
    expect((await POST(postReq({ product_id: ADDON }, proofFor()), ctx())).status).toBe(409);
    expect(writesOf(fake)).toEqual([]);
  });

  it.each(["growth", "professional", "enterprise", "internal"])("offers on the %s plan", async (plan) => {
    install(tenantWith({ plan }));
    expect((await (await GET(getReq(proofFor()), ctx())).json()).offers).toHaveLength(1);
  });

  it("offers nothing while the merchant has paused offers", async () => {
    const t = tenantWith({ offer_settings: { offers_paused: true } });
    const fake = install(t);
    expect((await (await GET(getReq(proofFor()), ctx())).json()).offers).toEqual([]);
    expect((await POST(postReq({ product_id: ADDON }, proofFor()), ctx())).status).toBe(409);
    expect(writesOf(fake)).toEqual([]);
  });

  it("offers nothing on an order the COD risk check flagged", async () => {
    const fake = install(tables({ orders: [order({ needs_attention: true, attention_reasons: ["high_risk_customer"] })] }));
    expect((await (await GET(getReq(proofFor()), ctx())).json()).offers).toEqual([]);
    expect((await POST(postReq({ product_id: ADDON }, proofFor()), ctx())).status).toBe(409);
    expect(writesOf(fake)).toEqual([]);
  });

  it("still offers when only the WhatsApp message failed", async () => {
    install(tables({ orders: [order({ needs_attention: true, attention_reasons: ["whatsapp_failed"] })] }));
    expect((await (await GET(getReq(proofFor()), ctx())).json()).offers).not.toEqual([]);
  });

  it("offers nothing after an add-on taken in the order form", async () => {
    const formLine = {
      ...parentLine,
      product_id: "d1b2c3d4-e5f6-4789-ab12-cd34ef567890",
      price: 8000,
      offer: { source: "bump", id: BUMP, placement: "form" },
    };
    const fake = install(tables({ orders: [order({ items: [parentLine, formLine] })] }));
    expect((await (await GET(getReq(proofFor()), ctx())).json()).offers).toEqual([]);
    expect((await POST(postReq({ product_id: ADDON }, proofFor()), ctx())).status).toBe(409);
    expect(writesOf(fake)).toEqual([]);
  });
});
