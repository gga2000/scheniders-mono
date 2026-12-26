import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { basketMark, basketOrderKey } from "@scheniders/shared/basket-link";
import { flushAfter } from "./testing/after-tasks";
import { A, B, BASKET_ID, CODE, TENANT, basket, line, linkRow, product } from "./testing/basket-rows";
import { createFakeSupabase, type FakeSupabase, type FakeSupabaseOptions, type Row } from "./testing/fake-supabase";

const M = vi.hoisted(() => ({ client: null as unknown, bot: false, draftView: false, queueTeamAlert: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({ createSupabaseServiceClient: () => M.client }));
vi.mock("./queries", () => ({ getProductImages: vi.fn() }));
vi.mock("./checkout-bot-check", () => ({ checkoutIsBot: async () => M.bot }));
vi.mock("./draft-view", () => ({ isDraftViewRequest: async () => M.draftView }));
vi.mock("./order-confirmation-queue", () => ({ queueTeamAlert: M.queueTeamAlert }));
vi.mock("./price-tests", () => ({ currentVisitorKey: async () => "this-visit" }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }) }));

import { readBasketLink } from "./basket-link";
import { basketOrderRequestSchema, placeBasketOrder, type BasketOrderRequest } from "./basket-order";

const ORDER_ID = "0b1c2d3e-4f50-4617-8293-a4b5c6d7e8f9";
const ZAINAB = { customer_name: "زينب علي", phone: "07712345678" };
const HOME = { address_details: "بغداد، زيونة شارع الربيعي", governorate_code: "BG" as const };
const free = { data: [{ allowed: true, remaining: 1, reset_at: new Date(Date.now() + 600_000).toISOString() }], error: null };
const NEW_ORDER = { data: { id: ORDER_ID, order_id: "4261225001" }, error: null };

let shop: FakeSupabase;
/** The shop with this basket in it; what create_storefront_order answers can be told. */
function open(link: Row = {}, over: { tables?: Record<string, Row[]>; rpc?: FakeSupabaseOptions["rpc"]; failingTables?: string[] } = {}): void {
  shop = createFakeSupabase(
    {
      tenants: [{ id: TENANT, status: "active", is_prospect: false, restrictions: null, store_config: { contact: { whatsapp_number: "07801112233" } }, store_config_v2: null }],
      basket_links: [linkRow({ basket: basket([line(A), line(B)], { customer_name: ZAINAB.customer_name, phone: ZAINAB.phone }), ...link })],
      products: [product(A), product(B, { display_name: "خير فيوجن", price: 20_000 })],
      product_variants: [],
      orders: [],
      abandoned_carts: [],
      api_rate_limits: [],
      ...over.tables,
    },
    { failingTables: over.failingTables, rpc: { consume_rate_limit: () => free, create_storefront_order: () => NEW_ORDER, ...over.rpc } },
  );
  M.client = shop.client;
}
/** The customer presses «اطلبها» on what the page shows now. */
async function press(over: Partial<BasketOrderRequest> = {}) {
  const link = await readBasketLink(TENANT, CODE);
  return placeBasketOrder({ tenant_id: TENANT, code: CODE, mark: link ? basketMark(link.checked) : "none", ...HOME, ...over }, new Headers({ "x-forwarded-for": "1.2.3.4" }));
}
const placed = () => shop.rpcCalls.filter((c) => c.fn === "create_storefront_order").map((c) => c.args._order_data as Row);

beforeEach(() => {
  M.bot = false;
  M.draftView = false;
  M.queueTeamAlert.mockReset();
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});
afterEach(() => vi.restoreAllMocks());

describe("placeBasketOrder", () => {
  it("places the order the team would have typed, to the address the customer wrote", async () => {
    open({ basket: basket([line(A), line(B, { quantity: 2, note: "كارت" })], { ...ZAINAB, notes: "اتصل قبل", internal_notes: "زبونة قديمة", source: "instagram" }) });
    expect(await press()).toEqual({ kind: "placed", order: { id: ORDER_ID, number: "4261225001", total: 76_000, deliveryFee: 5000 }, wroteItAll: false });
    expect(placed()).toEqual([
      expect.objectContaining({
        idempotency_key: basketOrderKey(BASKET_ID),
        ...ZAINAB,
        address_details: HOME.address_details,
        governorate_code: "BGD",
        city: "بغداد",
        price: 71_000,
        delivery_fee: 5000,
        discount_amount: 0,
        status: "confirmed",
        payment_status: "cod",
        source: "instagram",
        entered_by: "noor",
        last_status_changed_by_name: "Customer",
        notes: "اتصل قبل",
        internal_notes: "زبونة قديمة",
        items: [
          expect.objectContaining({ product_id: A, price: 31_000, quantity: 1 }),
          expect.objectContaining({ product_id: B, price: 20_000, quantity: 2, note: "كارت" }),
        ],
      }),
    ]);
    expect(placed()[0]).not.toHaveProperty("on_create");
    expect(placed()[0]).not.toHaveProperty("is_shop_order");
  });

  it("then tells the team, counts the number and takes the customer's old cart off the list", async () => {
    open({}, { tables: { abandoned_carts: [{ tenant_id: TENANT, phone: ZAINAB.phone, recovered_at: null }] } });
    await press();
    expect(M.queueTeamAlert).toHaveBeenCalledWith(ORDER_ID);
    const before = shop.rpcCalls.length;
    await flushAfter();
    const after = shop.rpcCalls.slice(before);
    expect(after.map((c) => c.fn).sort()).toEqual(["consume_rate_limit", "drop_visit_carts"]);
    expect(after.find((c) => c.fn === "drop_visit_carts")?.args).toEqual({ _tenant_id: TENANT, _visitor_key: "this-visit", _keep_phone: ZAINAB.phone });
    expect(shop.tables.abandoned_carts[0].recovered_at).toEqual(expect.any(String));
  });

  it("takes the name, the number and the address from a customer the team knows nothing of", async () => {
    open({ basket: basket([line(A)]) });
    expect(await press({ customer_name: "حيدر", phone: "+964 770 123 4567" })).toMatchObject({ kind: "placed", wroteItAll: true });
    expect(placed()[0]).toMatchObject({ customer_name: "حيدر", phone: "07701234567" });
    expect(await press()).toMatchObject({ kind: "refused" });
    expect(await press({ customer_name: "حيدر", phone: "0770 12" })).toEqual({ kind: "refused", error: "رقم الموبايل مو صحيح." });
    expect(placed()).toHaveLength(1);
  });

  it("goes to the team's own address when the customer leaves it, and never to a governorate alone", async () => {
    const team = { ...ZAINAB, governorate_code: "BAS", address_details: "العشار", prime_district: { id: 7, name: "العشار", state: "BAS" } };
    open({ basket: basket([line(A)], team) });
    await press({ address_details: undefined, governorate_code: undefined });
    expect(placed()[0]).toMatchObject({ address_details: "العشار", governorate_code: "BAS", city: "البصرة", prime_district: team.prime_district });
    // Another address: the courier's district was picked for the first.
    await press({ address_details: "الجزائر قرب المدرسة", governorate_code: "BA" });
    expect(placed()[1]).toMatchObject({ address_details: "الجزائر قرب المدرسة" });
    expect(placed()[1]).not.toHaveProperty("prime_district");
    open({ basket: basket([line(A)], { ...team, address_details: null }) });
    expect(await press({ address_details: undefined, governorate_code: undefined })).toMatchObject({ kind: "refused" });
    await press({ address_details: "العشار يم الجسر", governorate_code: "BA" });
    expect(placed()[0]).toMatchObject({ prime_district: team.prime_district });
  });

  it("keeps an agreed day that is still ahead, and marks a test as one without telling anyone", async () => {
    vi.useFakeTimers({ now: new Date("2026-12-25T09:00:00Z"), toFake: ["Date"] });
    open({ expires_at: "2026-12-27T00:00:00Z", basket: basket([line(A)], { ...ZAINAB, scheduled_date: "2026-12-28" }) });
    await press();
    expect(placed()[0].on_create).toEqual({ scheduled_date: "2026-12-28" });
    open({ expires_at: "2026-12-27T00:00:00Z", basket: basket([line(A)], { ...ZAINAB, scheduled_date: "2026-12-24", is_test: true }) });
    M.queueTeamAlert.mockReset();
    await press();
    expect(placed()[0].on_create).toEqual({ is_test: true });
    expect(M.queueTeamAlert).not.toHaveBeenCalled();
    vi.useRealTimers();
  });

  it("places nothing when the basket is not what the customer was shown", async () => {
    open();
    expect(await press({ mark: "older" })).toEqual({ kind: "stale", why: "changed" });
    open({}, { tables: { products: [product(A, { stock_quantity: 0 }), product(B, { is_archived: true })] } });
    expect(await press()).toEqual({ kind: "stale", why: "changed" });
    expect(placed()).toEqual([]);
  });

  it("places nothing after its days, for an unknown code or from another shop", async () => {
    open({ expires_at: new Date(Date.now() - 1000).toISOString() });
    expect(await press()).toEqual({ kind: "stale", why: "ended" });
    expect(await press({ code: "zzzzzzzzzz" })).toEqual({ kind: "stale", why: "ended" });
    expect(await press({ tenant_id: "22222222-2222-4222-8222-222222222222" })).toEqual({ kind: "stale", why: "ended" });
    expect(placed()).toEqual([]);
  });
});

describe("the customer's sorry credit", () => {
  const waits = (left: number, order: FakeSupabaseOptions["rpc"] = {}) => ({ customer_credit_left: () => ({ data: left, error: null }), create_storefront_order_with_credit: () => NEW_ORDER, ...order });
  const withCredit = () => shop.rpcCalls.filter((c) => c.fn === "create_storefront_order_with_credit").map((c) => c.args._order_data as Row);
  const known = { ...basket([line(A)], ZAINAB), discount: 1000, credit: 5000 };

  it("comes off as the team sent it, no more than waits now", async () => {
    open({ basket: known }, { rpc: waits(8000) });
    expect(await press()).toMatchObject({ kind: "placed", order: { total: 30_000, deliveryFee: 5000, credit: 5000 } });
    expect(withCredit()).toEqual([expect.objectContaining({ price: 25_000, discount_amount: 6000, credit_iqd: 5000 })]);
    open({ basket: known }, { rpc: waits(2000) });
    expect(await press()).toMatchObject({ order: { total: 33_000, credit: 2000 } });
    // Used up since: an order like any other.
    open({ basket: known }, { rpc: waits(0) });
    await press();
    expect(placed()).toEqual([expect.objectContaining({ price: 30_000, discount_amount: 1000 })]);
    expect(placed()[0]).not.toHaveProperty("credit_iqd");
  });

  it("stays on the number when the team left it for another time", async () => {
    open({ basket: { ...known, credit: 0 } }, { rpc: waits(5000) });
    expect(await press()).toMatchObject({ order: { total: 35_000 } });
    expect(withCredit()).toEqual([]);
  });

  it("comes off a number only the customer knew, as in the checkout", async () => {
    open({ basket: basket([line(A)]) }, { rpc: waits(5000) });
    expect(await press(ZAINAB)).toMatchObject({ kind: "placed", order: { total: 31_000, credit: 5000 } });
    expect(withCredit()).toEqual([expect.objectContaining({ phone: ZAINAB.phone, price: 26_000, credit_iqd: 5000 })]);
  });

  it("places nothing when another order takes it first, and shows what the basket costs now", async () => {
    const taken = { create_storefront_order_with_credit: () => ({ data: null, error: { message: "CREDIT_CHANGED", hint: "CREDIT_CHANGED" } }) };
    open({ basket: known }, { rpc: waits(5000, taken) });
    expect(await press()).toEqual({ kind: "stale", why: "changed" });
    open({ basket: basket([line(A)]) }, { rpc: waits(5000, taken) });
    expect(await press(ZAINAB)).toEqual({ kind: "refused", error: expect.stringContaining("رصيدك تغيّر") });
  });
});

describe("a basket that was ordered already", () => {
  const order = (over: Row = {}): Row => ({
    id: ORDER_ID, tenant_id: TENANT, order_id: "4261225001", price: "51000", delivery_fee: "5000", ...ZAINAB, governorate_code: "BGD",
    address_details: HOME.address_details, created_at: new Date().toISOString(), deleted_at: null, ...over,
  });
  const ordered = (over?: Row) => open({ ordered_at: new Date().toISOString(), order_id: ORDER_ID }, { tables: { orders: [order(over)] } });
  const theirs = { kind: "placed", order: { id: ORDER_ID, number: "4261225001", total: 56_000, deliveryFee: 5000 }, wroteItAll: false };

  it("gives the order to whoever wrote the same a moment ago", async () => {
    ordered();
    expect(await press()).toEqual(theirs);
    expect(await press(ZAINAB)).toEqual({ ...theirs, wroteItAll: true });
    expect(placed()).toEqual([]);
  });
  it("tells anyone else only that it was ordered", async () => {
    const taken = { kind: "stale", why: "ordered" };
    ordered();
    expect(await press({ address_details: "المنصور" })).toEqual(taken);
    expect(await press({ customer_name: "غيرها" })).toEqual(taken);
    ordered({ created_at: new Date(Date.now() - 11 * 60_000).toISOString() });
    expect(await press()).toEqual(taken);
    ordered({ deleted_at: new Date().toISOString() });
    expect(await press()).toEqual(taken);
    open({ ordered_at: new Date().toISOString() });
    expect(await press()).toEqual(taken);
  });
  it("answers the same when two taps land together", async () => {
    open({}, { tables: { orders: [order()] }, rpc: { create_storefront_order: () => ({ data: { id: ORDER_ID, order_id: "4261225001", idempotent_replay: true }, error: null }) } });
    expect(await press()).toEqual(theirs);
    expect(await press({ address_details: "المنصور" })).toEqual({ kind: "stale", why: "ordered" });
    expect(M.queueTeamAlert).not.toHaveBeenCalled();
  });
  it("says so when the store itself has the same order", async () => {
    open({}, { rpc: { create_storefront_order: () => ({ data: { id: ORDER_ID, order_id: "4261225001", idempotent_replay: true, duplicate_guard: true }, error: null }) } });
    expect(await press()).toEqual({ kind: "repeat" });
    await flushAfter();
    expect(shop.writes).toEqual([expect.objectContaining({ table: "order_events", op: "insert" })]);
  });
});

describe("a shop, a visitor or a database that says no", () => {
  const refuse = (code: string | undefined, hint?: string) => ({ create_storefront_order: () => ({ data: null, error: { message: "no", code, hint } }) });

  it("gives the shop's WhatsApp when it takes no orders", async () => {
    open({}, { tables: { tenants: [{ id: TENANT, status: "limited", is_prospect: false, restrictions: { blocks: { new_orders: true } }, store_config: { contact: { whatsapp_number: "07801112233" } }, store_config_v2: null }] } });
    expect(await press()).toEqual({ kind: "refused", error: "المتجر موقّف الطلبات هسه.", paused: true, storeWhatsapp: "07801112233" });
    open({}, { rpc: refuse("P0001", "BILLING_PAUSED") });
    expect(await press()).toMatchObject({ kind: "refused", paused: true, storeWhatsapp: "07801112233" });
  });
  it("stops a script, and whoever tries too often", async () => {
    open();
    M.bot = true;
    expect(await press()).toMatchObject({ kind: "refused", error: expect.stringContaining("حدّث الصفحة") });
    M.bot = false;
    open({}, { rpc: { consume_rate_limit: () => ({ data: [{ allowed: false, remaining: 0, reset_at: new Date(Date.now() + 60_000).toISOString() }], error: null }) } });
    expect(await press()).toMatchObject({ kind: "refused", retryAfterSeconds: expect.any(Number) });
    expect(placed()).toEqual([]);
  });
  it("throws when the database did not answer, and refuses when it refused", async () => {
    open({}, { rpc: refuse("57014") });
    await expect(press()).rejects.toThrow("did not answer");
    open({}, { rpc: refuse("23514") });
    expect(await press()).toEqual({ kind: "refused", error: "ما كدرنا نسجّل طلبك. جرّب مرة ثانية." });
    open({}, { failingTables: ["tenants"] });
    await expect(press()).rejects.toThrow("store read failed");
  });
  it("orders all the same when the risk check fails", async () => {
    open({}, { rpc: { cod_risk_signals: () => ({ data: null, error: { message: "down" } }) } });
    expect(await press()).toMatchObject({ kind: "placed" });
    expect(placed()[0]).not.toHaveProperty("risk_metadata");
  });
});

describe("basketOrderRequestSchema", () => {
  it("takes an address only with its governorate", () => {
    const body = { tenant_id: TENANT, code: CODE, mark: "abc" };
    expect(basketOrderRequestSchema.safeParse(body).success).toBe(true);
    expect(basketOrderRequestSchema.safeParse({ ...body, address_details: "زيونة" }).success).toBe(false);
    expect(basketOrderRequestSchema.safeParse({ ...body, governorate_code: "BG" }).success).toBe(false);
    expect(basketOrderRequestSchema.safeParse({ ...body, address_details: "زيونة", governorate_code: "BGD" }).success).toBe(false);
  });
});
