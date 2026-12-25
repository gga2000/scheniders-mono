import { beforeEach, describe, expect, it, vi } from "vitest";
import type { GroupLine } from "@scheniders/shared/group-basket";
import { groupOrderKey } from "@scheniders/shared/group-parts";
import { createFakeSupabase, type FakeSupabase, type Row } from "./testing/fake-supabase";

const M = vi.hoisted(() => ({ client: null as unknown, cookie: "", submitCheckout: vi.fn() }));
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: (name: string) => (name === "fm_group" && M.cookie ? { value: M.cookie } : undefined) }),
}));
vi.mock("@/lib/supabase/server", () => ({ createSupabaseServiceClient: () => M.client }));
vi.mock("@/app/actions/checkout", () => ({ submitCheckout: M.submitCheckout }));
vi.mock("@/lib/price-tests", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/price-tests")>()),
  runningPriceTestsFresh: async () => [],
  currentVisitorKey: async () => undefined,
}));

import { GET, POST } from "@/app/api/group-basket/route";
import { groupMember, memberBasket, orderGroupBasket, readGroupBasket, viewGroupBasket, type GroupOrder } from "./group-basket";

const [TENANT, OTHER_SHOP] = ["11111111-1111-4111-8111-111111111111", "22222222-2222-4222-8222-222222222222"];
const [A, B, BOX, PIECE, MADE_OF] = ["a", "b", "c", "d", "e"].map((c) => `${c.repeat(8)}-${c.repeat(4)}-4${c.repeat(3)}-8${c.repeat(3)}-${c.repeat(12)}`);
const SIZE = "f1111111-1111-4111-8111-111111111111";
const DAY = 24 * 60 * 60_000;

const product = (id: string, over: Row = {}): Row => ({
  id, tenant_id: TENANT, name: "Envoy", display_name: "انفوي بلو", price: 30_000, website_price: null, image_url: `https://cdn/${id}.jpg`,
  status: "active", is_visible: true, is_archived: false, is_supply: false, box_slots: null, stock_quantity: 50, reserved_quantity: 0, storefront_stock: null, storefront_sold_out: false, ...over,
});
const line = (product_id: string, quantity = 1, over: Partial<GroupLine> = {}): GroupLine => ({ product_id, variant_id: null, quantity, ...over });

/** Rows that come with the table's defaults, as the database fills them in. */
function table(defaults: (row: Row) => Row): Row[] {
  const rows: Row[] = [];
  rows.push = (...added) => added.reduce((_, row) => Array.prototype.push.call(rows, Object.defineProperties({}, { ...Object.getOwnPropertyDescriptors(defaults(row)), ...Object.getOwnPropertyDescriptors(row) })), 0);
  return rows;
}

let shop: FakeSupabase;
let joined = 0;
const people = () => shop.tables.group_basket_people;
const basket = () => shop.tables.group_baskets[0];

beforeEach(() => {
  M.cookie = "";
  joined = 0;
  M.submitCheckout.mockReset().mockResolvedValue({ success: true, orderId: "order", orderNumber: "4261225001" });
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  shop = createFakeSupabase(
    {
      tenants: [{ id: TENANT, plan: "team", status: "active", store_config_v2: { commerce: { gift_wrap: { enabled: true, price_iqd: 2000 } } } }],
      products: [product(A), product(B, { display_name: "خير فيوجن", price: 20_000 })],
      product_variants: [],
      product_tiered_pricing: [],
      product_categories: [],
      orders: [],
      group_baskets: table((row) => ({
        version: 0,
        expires_at: new Date(Date.now() + 3 * DAY).toISOString(),
        order_id: null,
        ordered_at: null,
        ordered_by: null,
        get group_basket_people() {
          return people().filter((p) => p.basket_id === row.id);
        },
      })),
      group_basket_people: table(() => ({ id: `person-${++joined}`, items: [], items_at: 0, joined_at: new Date(joined * 1000).toISOString() })),
    },
    {
      rpc: { consume_rate_limit: () => ({ data: [{ allowed: true, remaining: 9, reset_at: new Date().toISOString() }], error: null }) },
      // The triggers of 20261225121000_group_baskets.sql.
      refuseWrite(name, op) {
        if (name !== "group_basket_people") return null;
        if (basket().ordered_at || Date.parse(String(basket().expires_at)) <= Date.now()) return { message: "closed", hint: "GROUP_BASKET_CLOSED" };
        if (op === "insert" && people().length >= 12) return { message: "full", hint: "GROUP_BASKET_FULL" };
        basket().version = Number(basket().version) + 1;
        return null;
      },
    },
  );
  M.client = shop.client;
});

/** One person's phone: its own cookie, and what it asks the store. */
function phone() {
  let cookie = "";
  let clock = 1000;
  const send = async (body: object) => {
    M.cookie = cookie;
    const res = await POST(new Request("https://shop.test/api/group-basket", { method: "POST", headers: { "x-forwarded-for": "1.2.3.4" }, body: JSON.stringify({ tenant_id: TENANT, ...body }) }));
    const set = res.cookies.get("fm_group");
    if (set) cookie = set.value;
    return { status: res.status, body: res.status === 204 ? null : await res.json() };
  };
  const code = () => String(basket().code);
  return {
    send,
    start: (name: string, items: GroupLine[]) => send({ action: "start", name, items, at: ++clock }),
    join: (name: string) => send({ action: "join", code: code(), name }),
    part: (items: GroupLine[], at = ++clock) => send({ action: "part", code: code(), items, at }),
    leave: () => send({ action: "leave", code: code() }),
    cookie: () => cookie,
    /** What the page shows this phone. */
    async sees() {
      M.cookie = cookie;
      const row = await readGroupBasket(TENANT, code());
      if (!row) throw new Error("no basket");
      return viewGroupBasket(shop.tables.tenants[0] as unknown as Parameters<typeof viewGroupBasket>[0], row, await groupMember(TENANT));
    },
    async order(over: Partial<GroupOrder> = {}) {
      const { mark } = await this.sees();
      return orderGroupBasket(TENANT, { mark, name: "علي حسن", phone: "07712345678", address: "زيونة شارع الربيعي", governorate: "BG", shownTotal: 80_000, eventId: "event-1", ...over });
    },
  };
}

describe("coming into a basket", () => {
  it("starts with the cart of the one who makes it, and the others join by its link", async () => {
    const [ali, noor] = [phone(), phone()];
    expect(await ali.start("علي حسن", [line(A, 2)])).toEqual({ status: 200, body: { group: { code: basket().code, owner: "علي", names: ["علي"], pieces: 2, version: 1 } } });
    expect(await noor.join("نور")).toEqual({ status: 200, body: { group: { code: basket().code, owner: "علي", names: ["علي", "نور"], pieces: 2, version: 2 } } });
    expect(await noor.part([line(B)])).toMatchObject({ status: 200, body: { group: { pieces: 3, version: 3 } } });
    // The database holds no secret of theirs, only its hash.
    expect(JSON.stringify(people())).not.toContain(ali.cookie().split(".")[2]);
    expect(people().map((p) => p.items)).toEqual([[line(A, 2)], [line(B)]]);
  });

  it("knows a phone that is in it already, and turns away the thirteenth", async () => {
    const [ali, noor] = [phone(), phone()];
    await ali.start("علي", [line(A)]);
    await noor.join("نور");
    const before = noor.cookie();
    expect(await noor.join("نورة")).toMatchObject({ status: 200, body: { group: { names: ["علي", "نور"] } } });
    expect(noor.cookie()).toBe(before);
    for (let i = 3; i <= 12; i++) expect((await phone().join(`ضيف ${i}`)).status).toBe(200);
    expect(await phone().join("زينب")).toEqual({ status: 422, body: { full: true } });
  });

  it("takes no name that is none, no part of another kind, and no basket of another shop", async () => {
    const ali = phone();
    expect((await ali.start("❤️❤️", [line(A)])).status).toBe(400);
    expect((await ali.start("علي", [])).status).toBe(400);
    expect((await ali.start("علي", [line(A, 0)])).status).toBe(400);
    await ali.start("علي", [line(A)]);
    expect(await phone().send({ action: "join", tenant_id: OTHER_SHOP, code: basket().code, name: "نور" })).toEqual({ status: 409, body: { closed: "ended" } });
    M.cookie = ali.cookie();
    expect(await memberBasket(OTHER_SHOP)).toBeNull();
    expect(await memberBasket(TENANT)).toEqual({ state: "open", group: { code: basket().code, owner: "علي", names: ["علي"], pieces: 1, version: 1 } });
  });

  it("changes a part for the phone that holds it only, and never back to an older cart", async () => {
    const [ali, thief] = [phone(), phone()];
    await ali.start("علي", [line(A)]);
    await ali.part([line(A), line(B)], 5000);
    await ali.part([line(A)], 4000);
    expect(people()[0].items).toEqual([line(A), line(B)]);
    expect(await thief.part([])).toEqual({ status: 409, body: { closed: "ended" } });
    expect(people()[0].items).toEqual([line(A), line(B)]);
  });

  it("takes the pieces along when somebody leaves, or starts one of their own", async () => {
    const [ali, noor] = [phone(), phone()];
    await ali.start("علي", [line(A)]);
    await noor.join("نور");
    await noor.part([line(B)]);
    expect(await noor.leave()).toEqual({ status: 204, body: null });
    expect(noor.cookie()).toBe("");
    expect(people().map((p) => p.name)).toEqual(["علي"]);
    await noor.join("نور");
    await noor.start("نور", [line(B)]);
    expect(people().map((p) => [p.name, p.basket_id === basket().id])).toEqual([["علي", true], ["نور", false]]);
  });

  it("tells a phone that its basket was ordered or its time is over, and takes its place away", async () => {
    const [ali, noor] = [phone(), phone()];
    await ali.start("علي", [line(A)]);
    await noor.join("نور");
    basket().ordered_at = new Date().toISOString();
    expect(await noor.part([line(B)])).toEqual({ status: 409, body: { closed: "ordered" } });
    expect(noor.cookie()).toBe("");
    expect(await phone().join("زينب")).toEqual({ status: 409, body: { closed: "ordered" } });
    M.cookie = ali.cookie();
    expect(await memberBasket(TENANT)).toMatchObject({ state: "ordered" });
    basket().ordered_at = null;
    basket().expires_at = new Date(Date.now() - 1).toISOString();
    expect(await ali.part([line(B)])).toEqual({ status: 409, body: { closed: "ended" } });
  });

  it("says whether the basket changed without telling what is in it", async () => {
    const ali = phone();
    await ali.start("علي", [line(A)]);
    const ask = async (tenant: string) => {
      const res = await GET(new Request(`https://shop.test/api/group-basket?tenant=${tenant}&code=${String(basket().code)}`));
      return { status: res.status, body: await res.json() };
    };
    expect(await ask(TENANT)).toEqual({ status: 200, body: { version: 1, state: "open" } });
    expect((await ask(OTHER_SHOP)).status).toBe(404);
    expect((await ask("x")).status).toBe(400);
  });
});

describe("what is in it", () => {
  it("prices everybody's pieces together, so a quantity price counts what all of them took", async () => {
    shop.tables.product_tiered_pricing.push({ tenant_id: TENANT, product_id: A, min_quantity: 3, max_quantity: null, price: 25_000 });
    const [ali, noor] = [phone(), phone()];
    await ali.start("علي", [line(A, 2)]);
    await noor.join("نور");
    await noor.part([line(A), line(B, 1, { gift_wrap: true })]);
    const view = await noor.sees();
    expect(view.people).toEqual([
      { name: "علي", me: false, sum: 50_000, pieces: [expect.objectContaining({ title: "انفوي بلو", asked: 2, quantity: 2, price: 25_000 })] },
      {
        name: "نور", me: true, sum: 47_000,
        pieces: [expect.objectContaining({ quantity: 1, price: 25_000 }), expect.objectContaining({ title: "خير فيوجن", price: 22_000 })],
      },
    ]);
    expect(view.items).toEqual([
      { product_id: A, variant_id: null, name: "انفوي بلو", variant_name: null, price: 25_000, quantity: 3 },
      { product_id: B, variant_id: null, name: "خير فيوجن", variant_name: null, price: 22_000, quantity: 1, gift_wrap: true, gift_wrap_price: 2000 },
    ]);
    expect(view.photos).toEqual([{ id: A, image: `https://cdn/${A}.jpg` }, { id: B, image: `https://cdn/${B}.jpg` }]);
    expect(JSON.stringify(view)).not.toMatch(/person-|key_hash/);
  });

  it("gives what is left to who came first, and nothing of what sold out", async () => {
    Object.assign(shop.tables.products[0], { storefront_stock: 3 });
    shop.tables.products[1].storefront_sold_out = true;
    const [ali, noor] = [phone(), phone()];
    await ali.start("علي", [line(A, 2)]);
    await noor.join("نور");
    await noor.part([line(A, 2), line(B)]);
    const [first, second] = (await ali.sees()).people;
    expect(first.pieces).toEqual([expect.objectContaining({ asked: 2, quantity: 2 })]);
    expect(second.pieces).toEqual([expect.objectContaining({ asked: 2, quantity: 1 }), expect.objectContaining({ asked: 1, quantity: 0 })]);
    expect(second.sum).toBe(30_000);
    expect((await ali.sees()).items).toEqual([expect.objectContaining({ product_id: A, quantity: 3 })]);
  });

  it("sells by size or colour only with one chosen, and a box only when its pieces still fill it", async () => {
    shop.tables.product_variants.push({ id: SIZE, product_id: B, tenant_id: TENANT, name: "50 مل", price: 24_000, image_url: null, is_enabled: true });
    shop.tables.products.push(
      product(BOX, { display_name: "بوكس", price: 60_000, box_slots: 2, box_category_id: MADE_OF }),
      product(PIECE, { display_name: "شمعة", category_id: MADE_OF }),
    );
    const ali = phone();
    const full = line(BOX, 1, { box_pieces: [PIECE, PIECE] });
    await ali.start("علي", [line(B), line(B, 1, { variant_id: SIZE }), full, line(BOX, 1, { box_pieces: [PIECE] })]);
    const { items } = await ali.sees();
    expect(items.map((i) => [i.product_id, i.variant_name, i.price, i.box_pieces])).toEqual([[B, "50 مل", 24_000, undefined], [BOX, null, 60_000, [PIECE, PIECE]]]);
  });

  it("changes its mark with a piece or a price, and with nothing else", async () => {
    const [ali, noor] = [phone(), phone()];
    await ali.start("علي", [line(A)]);
    const { mark } = await ali.sees();
    await noor.join("نور");
    expect((await noor.sees()).mark).toBe(mark);
    shop.tables.products[0].price = 31_000;
    const dearer = (await noor.sees()).mark;
    expect(dearer).not.toBe(mark);
    await noor.part([line(B)]);
    expect((await noor.sees()).mark).not.toBe(dearer);
  });

  it("never takes a product it could not read for a sold out one", async () => {
    const ali = phone();
    await ali.start("علي", [line(A)]);
    M.client = createFakeSupabase(shop.tables, { failingTables: ["products"] }).client;
    await expect(ali.sees()).rejects.toThrow("products read failed");
  });
});

describe("ordering it", () => {
  async function two() {
    const [ali, noor] = [phone(), phone()];
    await ali.start("علي", [line(A, 2)]);
    await noor.join("نور");
    await noor.part([line(A), line(B)]);
    return { ali, noor };
  }
  const key = (person: number) => groupOrderKey(String(basket().id), String(people()[person].id), Number(basket().version));
  /** What the trigger on orders does. */
  function ordered(person: number) {
    shop.tables.orders.push({ id: "order", tenant_id: TENANT, items: [{ product_id: A, variant_id: null, price: "30000", quantity: 3 }], price: "85000", delivery_fee: "5000", discount_amount: "5000", deleted_at: null });
    Object.assign(basket(), { ordered_at: new Date().toISOString(), order_id: "order", ordered_by: people()[person].id });
  }

  it("is one order of everybody's pieces, through the store's checkout, by any one of them", async () => {
    const { noor } = await two();
    expect(await noor.order({ couponCode: "NOOR", offersShown: ["o1"] })).toMatchObject({ kind: "answered", result: { success: true } });
    expect(M.submitCheckout.mock.calls).toEqual([
      [
        {
          tenantId: TENANT,
          idempotencyKey: key(1),
          couponCode: "NOOR",
          purchaseEventId: "event-1",
          offersShown: ["o1"],
          shownTotal: 80_000,
          customer: { customer_name: "علي حسن", phone: "07712345678", governorate_code: "BG", city: "بغداد", address_details: "زيونة شارع الربيعي" },
          items: [
            { product_id: A, variant_id: null, name: "انفوي بلو", variant_name: null, price: 30_000, quantity: 3 },
            { product_id: B, variant_id: null, name: "خير فيوجن", variant_name: null, price: 20_000, quantity: 1 },
          ],
        },
      ],
    ]);
  });

  it("places nothing that is not what they were shown, and nothing for a phone that is not in it", async () => {
    const { ali } = await two();
    expect(await ali.order({ mark: "older" })).toEqual({ kind: "stale", why: "changed" });
    M.submitCheckout.mockResolvedValue({ success: false, issues: [{ product_id: A }] });
    expect(await ali.order()).toEqual({ kind: "stale", why: "changed" });
    M.submitCheckout.mockClear();
    expect(await phone().order()).toEqual({ kind: "stale", why: "ended" });
    basket().expires_at = new Date(Date.now() - 1).toISOString();
    expect(await ali.order()).toEqual({ kind: "stale", why: "ended" });
    expect(M.submitCheckout).not.toHaveBeenCalled();
  });

  it("goes by itself once more when somebody came in meanwhile, and shows what they added first", async () => {
    const { ali } = await two();
    const refusedBecauseChanged = () => {
      basket().version = Number(basket().version) + 1;
      return { success: false, error: "x" };
    };
    M.submitCheckout.mockImplementationOnce(async () => refusedBecauseChanged());
    expect(await ali.order()).toMatchObject({ kind: "answered", result: { success: true } });
    expect(M.submitCheckout.mock.calls.map(([sent]) => sent.idempotencyKey.split(":")[3])).toEqual(["3", "4"]);

    M.submitCheckout.mockImplementationOnce(async () => {
      people()[1].items = [line(A), line(B, 2)];
      return refusedBecauseChanged();
    });
    expect(await ali.order()).toEqual({ kind: "stale", why: "changed" });
  });

  it("answers a refusal of its own as the checkout said it, once", async () => {
    const { ali } = await two();
    M.submitCheckout.mockResolvedValue({ success: false, error: "رقم الموبايل مو صحيح." });
    expect(await ali.order()).toMatchObject({ kind: "answered", result: { success: false, error: "رقم الموبايل مو صحيح." } });
    expect(M.submitCheckout).toHaveBeenCalledTimes(1);
  });

  it("gives the one who ordered the same order again, and tells the others that it was ordered", async () => {
    const { ali, noor } = await two();
    ordered(0);
    expect(await noor.order()).toEqual({ kind: "stale", why: "ordered" });
    expect(M.submitCheckout).not.toHaveBeenCalled();
    expect(await ali.order()).toMatchObject({ kind: "answered", result: { success: true } });
    expect(M.submitCheckout.mock.calls[0][0].idempotencyKey).toBe(key(0));
  });

  it("then shows who took what at the order's own prices", async () => {
    const { noor } = await two();
    ordered(0);
    shop.tables.products[0].price = 99_000;
    const { people: who, order } = await noor.sees();
    expect(order).toEqual({ total: 90_000, deliveryFee: 5000, discount: 5000, byMe: false, by: "علي" });
    expect(who.map((p) => p.sum)).toEqual([60_000, 30_000]);
    // Not in the order: it sold out before.
    expect(who[1].pieces[1]).toMatchObject({ title: "خير فيوجن", asked: 1, quantity: 0 });
  });
});
