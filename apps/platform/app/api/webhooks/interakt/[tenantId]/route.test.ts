import { createHmac } from "node:crypto";
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { MemoryRow } from "@/lib/__fixtures__/memory-supabase";

const HOME = "22222222-2222-4222-8222-222222222222";
const SHOP_B = "33333333-3333-4333-8333-333333333333";
const SHOP_C = "44444444-4444-4444-8444-444444444444";
const ORDER = "aaaaaaaa-0000-4000-8000-000000000001";
const ORDER_B = "bbbbbbbb-0000-4000-8000-000000000001";
// One moment for every order: read newest first, two orders a millisecond apart would swap places.
const PLACED_AT = new Date().toISOString();
const SECRET = "interakt-secret";

const state = vi.hoisted(() => ({
    env: {} as Record<string, string | undefined>,
    allowed: [] as string[],
    db: null as import("@/lib/__fixtures__/memory-supabase").MemorySupabase | null,
}));

vi.mock("@/lib/env", () => ({ env: state.env }));
vi.mock("@/lib/interakt", () => ({ sharedSenderAllows: (id: string | null) => !!id && state.allowed.includes(id) }));
vi.mock("@/lib/supabase-server", async () => {
    const { MemorySupabase } = await import("@/lib/__fixtures__/memory-supabase");
    const db = new MemorySupabase();
    state.db = db;
    return { createSupabaseServiceClient: () => db.client() };
});

import { createSupabaseServiceClient } from "@/lib/supabase-server";
import { POST } from "./route";

createSupabaseServiceClient();
const db = state.db!;

const ITEMS = [{ product_id: "p1", name: "عطر", quantity: 1, price: 29750 }];

function order(values: MemoryRow = {}): MemoryRow {
    return {
        id: ORDER, order_id: "1001", tenant_id: HOME, status: "contacted", phone: "07700000000",
        customer_name: "علي", city: "بغداد", items: ITEMS, price: 29750, discount_amount: 0, delivery_fee: 0,
        payment_status: "pending", is_gift: false, payer: null, version: 3, attention_reasons: null, needs_attention: false,
        deleted_at: null, is_archived: false, created_at: PLACED_AT, ...values,
    };
}

function shopAddress(tenantId: string, plan: string, credentials: MemoryRow = { webhook_secret: SECRET }) {
    db.rows("tenant_integrations").push({ tenant_id: tenantId, provider: "interakt", is_active: true, credentials });
    db.rows("tenants").push({ id: tenantId, plan });
}

function press(button: string, callback: string | null = ORDER, messageId: string | null = null) {
    return {
        type: "message_api_clicked",
        data: {
            customer: { phone_number: "7700000000", country_code: "+964" },
            message: { ...(messageId ? { id: messageId } : {}), button_text: button, ...(callback ? { context: { callback_data: callback } } : {}) },
        },
    };
}

function post(body: unknown, opts: { to?: string; query?: string; headers?: Record<string, string>; sign?: boolean } = {}) {
    const raw = JSON.stringify(body);
    const to = opts.to ?? HOME;
    const signature: Record<string, string> = opts.sign === false ? {} : { "Interakt-Signature": `sha256=${createHmac("sha256", SECRET).update(raw).digest("hex")}` };
    return POST(
        new NextRequest(`https://app.example.com/api/webhooks/interakt/${to}${opts.query ? `?${opts.query}` : ""}`, {
            method: "POST", body: raw, headers: { ...signature, ...opts.headers },
        }),
        { params: Promise.resolve({ tenantId: to }) },
    );
}

const find = (id = ORDER) => db.rows("orders").find((o) => o.id === id)!;
const inbound = () => db.rows("whatsapp_logs").filter((l) => l.direction === "inbound");
const bell = () => db.rows("notifications");

function setEnv(env: Record<string, string>) {
    for (const k of Object.keys(state.env)) delete state.env[k];
    Object.assign(state.env, env);
}

beforeEach(() => {
    db.tables = {};
    db.errors = {};
    db.beforeUpdate = {};
    state.allowed = [HOME, SHOP_B];
    setEnv({});
    vi.spyOn(console, "info").mockImplementation(() => {});
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

describe("POST /api/webhooks/interakt/[tenantId]: auth", () => {
    const confirm = press("تأكيد ✅");
    const unsigned = (opts: Parameters<typeof post>[1] = {}) => post(confirm, { sign: false, ...opts });

    beforeEach(() => {
        shopAddress(HOME, "internal");
        db.rows("orders").push(order());
    });

    it("monitor: no webhook_secret configured, still confirms and logs unconfigured", async () => {
        db.rows("tenant_integrations")[0].credentials = { api_key: "k" };
        setEnv({ WEBHOOK_AUTH_MODE: "monitor" });
        expect((await unsigned()).status).toBe(200);
        expect(find().status).toBe("confirmed");
        expect(vi.mocked(console.warn).mock.calls.some((c) => String(c[0]).includes(`"outcome":"unconfigured"`))).toBe(true);
    });

    it("monitor: secret configured but none presented, processes", async () => {
        setEnv({ WEBHOOK_AUTH_MODE: "monitor" });
        expect((await unsigned()).status).toBe(200);
        expect(find().status).toBe("confirmed");
    });

    it.each([
        ["no mode set, unsigned (default enforce)", {}, {}],
        ["a wrong token", {}, { query: "token=wrong" }],
        ["a forged Interakt-Signature", {}, { headers: { "Interakt-Signature": "sha256=deadbeef" } }],
        ["enforce, no credential", { INTERAKT_WEBHOOK_AUTH_MODE: "enforce" }, {}],
    ])("refuses: %s", async (_name, env, opts) => {
        setEnv(env as Record<string, string>);
        expect((await unsigned(opts)).status).toBe(401);
        expect(find().status).toBe("contacted");
    });

    it("enforce: no webhook_secret configured fails closed", async () => {
        db.rows("tenant_integrations")[0].credentials = {};
        expect((await unsigned({ query: "token=anything" })).status).toBe(401);
    });

    it.each([
        ["the ?token=", { query: `token=${SECRET}` }],
        ["the x-interakt-secret header", { headers: { "x-interakt-secret": SECRET } }],
    ])("accepts %s", async (_name, opts) => {
        expect((await unsigned(opts)).status).toBe(200);
        expect(find().status).toBe("confirmed");
    });

    it("accepts a valid Interakt-Signature, and stamps the shop on every row it writes (NEW-P1-17)", async () => {
        expect((await post(confirm)).status).toBe(200);
        expect(db.rows("order_status_history")).toMatchObject([{ order_id: ORDER, to_status: "confirmed", tenant_id: HOME }]);
        expect(inbound()).toMatchObject([{ order_uuid: ORDER, tenant_id: HOME }]);
        expect(bell()).toHaveLength(0);
    });
});

describe("one number, several shops (D1)", () => {
    beforeEach(() => {
        shopAddress(HOME, "internal");
        db.rows("orders").push(order(), order({ id: ORDER_B, order_id: "2001", tenant_id: SHOP_B }));
    });

    it("confirms the order the message was about, in its own shop, and leaves the address's shop alone", async () => {
        const res = await post(press("تأكيد الطلب", ORDER_B));
        expect(await res.json()).toMatchObject({ order_id: "2001", new_status: "confirmed" });
        expect(find(ORDER_B).status).toBe("confirmed");
        expect(find(ORDER).status).toBe("contacted");
        expect(db.rows("order_status_history")).toMatchObject([{ order_id: ORDER_B, tenant_id: SHOP_B }]);
        expect(inbound()).toMatchObject([{ order_uuid: ORDER_B, tenant_id: SHOP_B }]);
    });

    it("saves another button on the order's own shop too", async () => {
        await post(press("لا شكراً", ORDER_B));
        expect(inbound()).toMatchObject([{ order_uuid: ORDER_B, tenant_id: SHOP_B, template_name: "customer_reply" }]);
    });

    it("an order id that is not found never falls back to the phone", async () => {
        const res = await post(press("تأكيد", "cccccccc-0000-4000-8000-000000000001"));
        expect(res.status).toBe(404);
        expect(find(ORDER).status).toBe("contacted");
    });

    it("leaves a shop off the shared sender list alone", async () => {
        state.allowed = [HOME];
        expect((await post(press("تأكيد", ORDER_B))).status).toBe(404);
        expect(find(ORDER_B).status).toBe("contacted");
    });

    it("without an order id, refuses to guess between two shops waiting on one phone", async () => {
        await post(press("إلغاء", null));
        // Kept on both, each shop's bell rings once (R3-D8).
        for (const id of [ORDER, ORDER_B]) expect(find(id)).toMatchObject({ status: "contacted", attention_reasons: ["reply_wrote"] });
        expect(inbound().map((l) => l.tenant_id)).toEqual([HOME, SHOP_B]);
        expect(bell().map((l) => l.tenant_id)).toEqual([HOME, SHOP_B]);
    });

    it("without an order id, takes the only shop waiting on the phone", async () => {
        find(ORDER).status = "delivered";
        await post(press("تأكيد", null));
        expect(find(ORDER_B).status).toBe("confirmed");
    });

    it("a merchant's own address never touches another shop, even when it is signed and on the list", async () => {
        shopAddress(SHOP_B, "growth");
        expect((await post(press("تأكيد", ORDER), { to: SHOP_B })).status).toBe(404);
        expect(find(ORDER).status).toBe("contacted");
        // Its own order still works.
        expect((await post(press("تأكيد", ORDER_B), { to: SHOP_B })).status).toBe(200);
        expect(find(ORDER_B).status).toBe("confirmed");
    });

    it("an unsigned delivery stays inside the address's shop", async () => {
        setEnv({ WEBHOOK_AUTH_MODE: "monitor" });
        expect((await post(press("تأكيد", ORDER_B), { sign: false })).status).toBe(404);
        expect(find(ORDER_B).status).toBe("contacted");
    });

    const receipt = (id: string, callback: string) => ({ type: "message_api_delivered", data: { message: { id, context: { callback_data: callback } }, customer: { phone_number: "7700000000" } } });

    it("a receipt is recorded for the shop that sent the message, which is the one charged", async () => {
        db.rows("whatsapp_logs").push({ direction: "outbound", status: "sent", interakt_message_id: "m-b", tenant_id: SHOP_B, order_id: "2001", order_uuid: ORDER_B, template_name: "t" });
        await post(receipt("m-b", ORDER_B));
        expect(db.rows("whatsapp_logs")[1]).toMatchObject({ direction: "status_update", status: "delivered", tenant_id: SHOP_B, order_uuid: ORDER_B });
    });

    it("a receipt that beats its send's log line goes to the order's shop, not the address's", async () => {
        await post(receipt("m-new", ORDER_B));
        expect(db.rows("whatsapp_logs")[0]).toMatchObject({ direction: "status_update", tenant_id: SHOP_B, order_uuid: ORDER_B, order_id: "2001" });
    });

    it("a merchant's own address cannot write a receipt on another shop's message", async () => {
        shopAddress(SHOP_C, "growth");
        db.rows("whatsapp_logs").push({ direction: "outbound", status: "sent", interakt_message_id: "m-b", tenant_id: SHOP_B, order_uuid: ORDER_B });
        await post(receipt("m-b", ORDER_B), { to: SHOP_C });
        expect(db.rows("whatsapp_logs")[1]).toMatchObject({ direction: "status_update", tenant_id: SHOP_C, order_uuid: null });
    });
});

describe("«تأكيد بالخصم» (D2)", () => {
    const offer = (values: MemoryRow = {}) => ({ order_price: 29750, order_discount: 0, delivery_fee: 0, offered_price: 26775, ...values });
    const sentDiscount = (payload: MemoryRow, messageId: string | null = null) =>
        db.rows("whatsapp_logs").push({ direction: "outbound", status: "sent", tenant_id: HOME, order_uuid: ORDER, template_name: "order_discount_offer_v3", interakt_message_id: messageId, created_at: "2026-12-20T10:00:00Z", payload });
    const accept = (messageId: string | null = null) => post(press("تأكيد بالخصم", ORDER, messageId));

    beforeEach(() => {
        shopAddress(HOME, "internal");
        db.rows("orders").push(order());
    });

    it("confirms at the promised price, and records the cut as the order's discount", async () => {
        sentDiscount({ offer: offer() });
        await accept();
        expect(find()).toMatchObject({ status: "confirmed", price: 26775, discount_amount: 2975, needs_attention: false });
        expect(bell()).toHaveLength(0);
    });

    it("adds to a discount the order already had", async () => {
        Object.assign(find(), { discount_amount: 1000 });
        sentDiscount({ offer: offer({ order_discount: 1000 }) });
        await accept();
        expect(find()).toMatchObject({ price: 26775, discount_amount: 3975 });
    });

    it("honours the message the customer pressed, not the newest one", async () => {
        sentDiscount({ offer: offer() }, "first");
        sentDiscount({ offer: offer({ offered_price: 25000 }) }, "second");
        await accept("first");
        expect(find()).toMatchObject({ price: 26775, needs_attention: false });
    });

    it("asks staff when two prices went out and the press does not say which", async () => {
        sentDiscount({ offer: offer() }, "first");
        sentDiscount({ offer: offer({ offered_price: 25000 }) }, "second");
        await accept();
        expect(find()).toMatchObject({ status: "confirmed", price: 29750, attention_reasons: ["reply_discount_check"] });
    });

    it("a later press says nothing new after staff changed the order", async () => {
        sentDiscount({ offer: offer() });
        await accept();
        Object.assign(find(), { price: 56775 });
        db.rows("whatsapp_logs").filter((r) => r.direction === "inbound").forEach((r) => { r.created_at = "2026-12-20T11:00:00Z"; });
        await accept("another-press");
        expect(find()).toMatchObject({ price: 56775, needs_attention: false });
    });

    it("a second press never takes the discount off twice", async () => {
        sentDiscount({ offer: offer() });
        await accept();
        await accept();
        expect(find()).toMatchObject({ price: 26775, discount_amount: 2975, needs_attention: false });
        expect(inbound()).toHaveLength(1);
    });

    it("leaves a price staff already set to the promise as it is", async () => {
        Object.assign(find(), { price: 26775, discount_amount: 2975 });
        sentDiscount({ offer: offer() });
        await accept();
        expect(find()).toMatchObject({ status: "confirmed", price: 26775, discount_amount: 2975, needs_attention: false });
    });

    it.each([
        ["the message kept no price", {}, {}],
        ["the products changed after it", { items: [...ITEMS, { product_id: "p2", name: "شمعة", quantity: 1, price: 5000 }], price: 34750 }, { offer: true }],
        ["the price changed after it", { price: 28000 }, { offer: true }],
        ["the delivery fee changed after it", { delivery_fee: 5000 }, { offer: true }],
        ["the order was paid since", { payment_status: "paid" }, { offer: true }],
    ])("confirms, leaves the price and asks staff to check when %s", async (_name, change, kept) => {
        Object.assign(find(), change);
        const before = find().price;
        sentDiscount("offer" in kept ? { offer: offer() } : { templateType: "discount" });
        await accept();
        expect(find()).toMatchObject({ status: "confirmed", price: before, discount_amount: 0, needs_attention: true, attention_reasons: ["reply_discount_check"] });
        expect(bell()).toMatchObject([{ tenant_id: HOME, type: "order.customer_reply", entity_id: ORDER, payload: { reason: "reply_discount_check" } }]);
    });

    it("works the price out again when the order changes while it is being confirmed", async () => {
        sentDiscount({ offer: offer() });
        db.beforeUpdate.orders = () => Object.assign(find(), { price: 34750, items: [...ITEMS, { product_id: "p2", name: "شمعة", quantity: 1, price: 5000 }], version: 4 });
        await accept();
        expect(find()).toMatchObject({ status: "confirmed", price: 34750, discount_amount: 0, attention_reasons: ["reply_discount_check"] });
    });

    it("tells staff when the discount is accepted after a full-price confirm", async () => {
        find().status = "confirmed";
        sentDiscount({ offer: offer() });
        await accept();
        expect(find()).toMatchObject({ price: 29750, attention_reasons: ["reply_discount_check"] });
    });

    it("the plain confirm button changes no price", async () => {
        sentDiscount({ offer: offer() });
        await post(press("تأكيد الطلب"));
        expect(find()).toMatchObject({ status: "confirmed", price: 29750, discount_amount: 0, needs_attention: false });
    });
});

describe("a yes to a message sent before the price went up", () => {
    const STAFF = "f0000000-0000-4000-8000-000000000001";
    const sent = (created_at: string, id: string | null = null) =>
        db.rows("whatsapp_logs").push({ direction: "outbound", status: "sent", tenant_id: HOME, order_uuid: ORDER, interakt_message_id: id, created_at });
    const edited = (fields: MemoryRow[], values: MemoryRow = {}) =>
        db.rows("order_events").push({ tenant_id: HOME, order_id: ORDER, kind: "edit", actor_id: STAFF, created_at: "2026-12-20T11:00:00Z", data: { fields }, ...values });
    const price = (old: number, now: number) => [{ f: "items", old: "عطر", new: "عطر ×2" }, { f: "price", old, new: now }];

    beforeEach(() => {
        shopAddress(HOME, "internal");
        db.rows("orders").push(order());
    });

    it("confirms, and asks staff to tell the customer the new price", async () => {
        sent("2026-12-20T10:00:00Z");
        edited(price(20000, 29750));
        await post(press("تأكيد الطلب"));
        expect(find()).toMatchObject({ status: "confirmed", price: 29750, needs_attention: true, attention_reasons: ["reply_old_price"] });
        expect(bell()).toMatchObject([{ tenant_id: HOME, entity_id: ORDER, payload: { reason: "reply_old_price" } }]);
    });

    it.each([
        ["the price went down", () => { sent("2026-12-20T10:00:00Z"); edited(price(35000, 29750)); }],
        ["a new message went out after the raise", () => { sent("2026-12-20T10:00:00Z"); edited(price(20000, 29750)); sent("2026-12-20T12:00:00Z"); }],
        ["the customer added the piece themselves", () => { sent("2026-12-20T10:00:00Z"); edited(price(20000, 29750), { actor_id: null }); }],
        ["only the address changed", () => { sent("2026-12-20T10:00:00Z"); edited([{ f: "address", old: "أ", new: "ب" }]); }],
    ])("says nothing when %s", async (_name, before) => {
        before();
        await post(press("تأكيد الطلب"));
        expect(find()).toMatchObject({ status: "confirmed", needs_attention: false });
        expect(bell()).toHaveLength(0);
    });

    it("judges by the message that was pressed, not the newest one", async () => {
        sent("2026-12-20T10:00:00Z", "old");
        edited(price(20000, 29750));
        sent("2026-12-20T12:00:00Z", "new");
        await post(press("تأكيد الطلب", ORDER, "old"));
        expect(find().attention_reasons).toEqual(["reply_old_price"]);
    });
});

describe("trashed and archived orders (D3)", () => {
    it.each([["trashed", { deleted_at: "2026-12-06T14:13:00Z" }], ["archived", { is_archived: true }]])("a press never confirms a %s order", async (_name, closed) => {
        shopAddress(HOME, "internal");
        db.rows("orders").push(order(closed));
        expect((await post(press("تأكيد"))).status).toBe(200);
        expect((await post(press("تأكيد", null))).status).toBe(404);
        expect(find()).toMatchObject({ status: "contacted", needs_attention: false });
        expect(bell()).toHaveLength(0);
    });

    it("an order trashed while the press is handled stays trashed and unconfirmed", async () => {
        shopAddress(HOME, "internal");
        db.rows("orders").push(order());
        db.beforeUpdate.orders = () => { find().deleted_at = "2026-12-24T10:00:00Z"; };
        await post(press("تأكيد"));
        expect(find().status).toBe("contacted");
    });
});

describe("a press after the order moved on (D4)", () => {
    beforeEach(() => shopAddress(HOME, "internal"));

    it.each([
        ["إلغاء الطلب", "confirmed", "reply_wants_cancel"],
        ["إلغاء الطلب", "in_transit", "reply_wants_cancel"],
        ["تأكيد الطلب", "no_response", "reply_wants_confirm"],
        ["تأكيد الطلب", "cancelled", "reply_wants_confirm"],
    ])("«%s» on %s keeps the status, keeps the press and rings staff", async (button, status, reason) => {
        db.rows("orders").push(order({ status, attention_reasons: ["duplicate_order"], needs_attention: true }));
        const res = await post(press(button, ORDER, "m-9"));
        expect(res.status).toBe(200);
        expect(find()).toMatchObject({ status, needs_attention: true, attention_reasons: ["duplicate_order", reason] });
        expect(inbound()).toMatchObject([{ order_uuid: ORDER, interakt_message_id: "m-9", payload: { reply_text: button } }]);
        expect(bell()).toMatchObject([{ payload: { customer: "علي", reason }, priority: "high" }]);
        expect(db.rows("order_status_history")).toHaveLength(0);

        // Interakt delivers the same press again.
        await post(press(button, ORDER, "m-9"));
        expect(inbound()).toHaveLength(1);
        expect(bell()).toHaveLength(1);
    });

    it("a press that agrees with the order is kept without a flag", async () => {
        db.rows("orders").push(order({ status: "delivered" }));
        await post(press("تأكيد الطلب"));
        expect(inbound()).toHaveLength(1);
        expect(find().needs_attention).toBe(false);
        expect(bell()).toHaveLength(0);
    });

    it("staff moving the order while the press is handled wins, and the press is kept", async () => {
        db.rows("orders").push(order());
        db.beforeUpdate.orders = () => { find().status = "confirmed"; };
        await post(press("إلغاء"));
        expect(find()).toMatchObject({ status: "confirmed", attention_reasons: ["reply_wants_cancel"] });
        expect(inbound()).toHaveLength(1);
    });

    it("answers 500 when the press cannot be saved, so Interakt sends it again", async () => {
        db.rows("orders").push(order({ status: "confirmed" }));
        db.errors.whatsapp_logs = { message: "down" };
        expect((await post(press("إلغاء"))).status).toBe(500);
        expect(bell()).toHaveLength(0);
    });

    it("an unsigned press after the order moved on writes nothing", async () => {
        setEnv({ WEBHOOK_AUTH_MODE: "monitor" });
        db.rows("orders").push(order({ status: "confirmed" }));
        await post(press("إلغاء"), { sign: false });
        expect(inbound()).toHaveLength(0);
        expect(find().needs_attention).toBe(false);
    });
});

describe("a reply that is neither confirm nor cancel", () => {
    const typed = { type: "message_received", data: { customer: { phone_number: "7700000000", country_code: "+964" }, message: { id: "in-1", message: "اريد اغير العنوان" } } };

    beforeEach(() => {
        shopAddress(HOME, "internal");
        db.rows("orders").push(order({ status: "in_transit" }));
    });

    it("is saved on the customer's order once and rings once; the order stays where it was", async () => {
        await post(typed);
        await post(typed);
        expect(inbound()).toMatchObject([{ tenant_id: HOME, order_uuid: ORDER, status: "text", interakt_message_id: "in-1", payload: { reply_text: "اريد اغير العنوان" } }]);
        expect(find()).toMatchObject({ status: "in_transit", attention_reasons: ["reply_wrote"] });
        expect(bell()).toHaveLength(1);
    });

    it("is not saved from an unsigned request", async () => {
        setEnv({ WEBHOOK_AUTH_MODE: "monitor" });
        expect((await post(typed, { sign: false })).status).toBe(200);
        expect(inbound()).toHaveLength(0);
    });

    it("«أعيدوا التوصيل» flags the order and rings staff (D12)", async () => {
        await post(press("أعيدوا التوصيل"));
        expect(find()).toMatchObject({ status: "in_transit", attention_reasons: ["reply_deliver_again"] });
        expect(bell()).toMatchObject([{ payload: { reason: "reply_deliver_again" } }]);
        expect(inbound()).toHaveLength(1);
    });

    it("«أعيدوا التوصيل» on a delivered order is only kept", async () => {
        find().status = "delivered";
        await post(press("أعيدوا التوصيل"));
        expect(find().needs_attention).toBe(false);
        expect(inbound()).toHaveLength(1);
    });
});

describe("what a customer types", () => {
    let sent = 0;
    const type = (message: string) => post({ type: "message_received", data: { customer: { phone_number: "7700000000", country_code: "+964" }, message: { id: `typed-${sent += 1}`, message } } });

    beforeEach(() => shopAddress(HOME, "internal"));

    it.each(["confirmed", "in_transit"])("«إلغاء الطلب» on a %s order is kept, flagged and rung (R3-D1)", async (status) => {
        db.rows("orders").push(order({ status }));
        expect((await type("إلغاء الطلب")).status).toBe(200);
        expect(find()).toMatchObject({ status, attention_reasons: ["reply_wants_cancel"] });
        expect(bell()).toMatchObject([{ payload: { reason: "reply_wants_cancel" } }]);
        expect(inbound()).toHaveLength(1);
    });

    it.each([
        "لا تسوي الغاء اريد الطلب",
        "ليش الغاء؟ انا اريده",
        "شلون الغاء منتج واحد بس من الطلب",
        "اريد اغير العنوان قبل تأكيد الطلب",
        "شنو يعني تأكيد؟",
        "ما اريد تأكيد الطلب هسه",
        "ما اريده",
    ])("the sentence «%s» moves nothing and goes to a person (R3-D3, R3-D2)", async (words) => {
        db.rows("orders").push(order());
        await type(words);
        expect(find()).toMatchObject({ status: "contacted", attention_reasons: ["reply_wrote"] });
        expect(bell()).toMatchObject([{ payload: { reason: "reply_wrote" } }]);
        expect(inbound()).toHaveLength(1);
    });

    it.each([
        ["الغاء", "cancelled"], ["الغي الطلب", "cancelled"], ["اريد الغاء الطلب", "cancelled"], ["إلغاء الطلب رجاءً", "cancelled"],
        ["تأكيد ✅", "confirmed"], ["اكد الطلب", "confirmed"],
    ])("the plain answer «%s» still makes it %s", async (words, status) => {
        db.rows("orders").push(order());
        await type(words);
        expect(find().status).toBe(status);
    });

    it("several messages ring once, and all are kept", async () => {
        db.rows("orders").push(order());
        await type("وين وصل طلبي");
        await type("الو");
        expect(bell()).toHaveLength(1);
        expect(inbound()).toHaveLength(2);
    });

    it("the discount message's «لا شكراً» is heard (R3-D2)", async () => {
        db.rows("orders").push(order());
        await post(press("لا شكراً"));
        expect(find().attention_reasons).toEqual(["reply_wrote"]);
        expect(bell()).toHaveLength(1);
    });
});

describe("a database that does not answer", () => {
    it("answers 500 so Interakt delivers the customer's tap again, instead of refusing it for good", async () => {
        shopAddress(HOME, "growth");
        db.rows("orders").push(order());
        db.errors.tenant_integrations = { message: "timeout" };
        expect((await post(press("تأكيد الطلب"))).status).toBe(500);
        expect(find().status).toBe("contacted");
    });
});

describe("answers that used to be lost (round 3, D6 to D10)", () => {
    const SECOND = "aaaaaaaa-0000-4000-8000-000000000002";
    const from = (phone: string, message: MemoryRow) => ({ type: "message_received", data: { customer: { phone_number: phone, country_code: "+964" }, message } });

    beforeEach(() => shopAddress(HOME, "internal"));

    it("a yes that beats our own record of the send still confirms (D6)", async () => {
        db.rows("orders").push(order({ status: "new", confirmation_dispatched_at: "2026-12-25T10:00:00Z" }));
        await post(press("تأكيد الطلب"));
        expect(find().status).toBe("confirmed");
        expect(db.rows("order_status_history")).toMatchObject([{ from_status: "new", to_status: "confirmed" }]);
    });

    it("a new order whose message never went out is not moved, only flagged", async () => {
        db.rows("orders").push(order({ status: "new", confirmation_dispatched_at: null }));
        await post(press("تأكيد الطلب"));
        expect(find()).toMatchObject({ status: "new", attention_reasons: ["reply_wrote"] });
    });

    it.each([
        ["إلغاء الطلب", "suspended", "reply_wants_cancel"], ["تأكيد الطلب", "suspended", "reply_wants_confirm"], ["إلغاء الطلب", "no_response", "reply_wants_cancel"],
    ])("«%s» on a %s order reaches staff (D6)", async (button, status, reason) => {
        db.rows("orders").push(order({ status }));
        await post(press(button));
        expect(find()).toMatchObject({ status, attention_reasons: [reason] });
        expect(bell()).toHaveLength(1);
    });

    it("the last word counts: yes, cancel, yes leaves no cancel mark (D7)", async () => {
        db.rows("orders").push(order({ attention_reasons: ["duplicate_order"], needs_attention: true }));
        await post(press("تأكيد الطلب", ORDER, "p-1"));
        // Half a minute between the presses; the newest answer is told by its time.
        inbound()[0].created_at = new Date(Date.now() - 30_000).toISOString();
        await post(press("إلغاء الطلب", ORDER, "p-2"));
        expect(find().attention_reasons).toEqual(["duplicate_order", "reply_wants_cancel"]);
        await post(press("تأكيد الطلب", ORDER, "p-3"));
        expect(find()).toMatchObject({ status: "confirmed", needs_attention: true, attention_reasons: ["duplicate_order"] });
        expect(inbound()).toHaveLength(3);
    });

    it("a cancel after a yes on a parked order replaces it (D7)", async () => {
        db.rows("orders").push(order({ status: "suspended" }));
        await post(press("تأكيد الطلب", ORDER, "p-1"));
        await post(press("إلغاء الطلب", ORDER, "p-2"));
        expect(find().attention_reasons).toEqual(["reply_wants_cancel"]);
    });

    it.each([["Audio", "رسالة صوتية"], ["Image", "صورة"], ["Location", "موقع"]])("a message without words (%s) is kept and rings (D8)", async (kind, words) => {
        db.rows("orders").push(order());
        await post(from("7700000000", { id: "v-1", message: "", message_content_type: kind }));
        expect(find()).toMatchObject({ status: "contacted", attention_reasons: ["reply_wrote"] });
        expect(inbound()).toMatchObject([{ payload: { reply_text: words } }]);
        expect(bell()).toHaveLength(1);
    });

    it("the order's second phone is heard, and someone's own order comes first (D8)", async () => {
        db.rows("orders").push(order({ secondary_phone: "07711111111" }));
        await post(from("7711111111", { id: "s-1", message: "ما اريده" }));
        expect(find().attention_reasons).toEqual(["reply_wrote"]);
        await post(from("7711111111", { id: "s-2", message: "إلغاء" }));
        expect(find().status).toBe("cancelled");

        db.rows("orders").push(order({ id: SECOND, order_id: "1002", phone: "07711111111" }), order({ id: ORDER_B, order_id: "1003", secondary_phone: "07711111111" }));
        await post(from("7711111111", { id: "s-3", message: "تأكيد" }));
        expect([find(SECOND).status, find(ORDER_B).status]).toEqual(["confirmed", "contacted"]);
    });

    it("a typed yes with two orders waiting moves neither, and both cards say it (D9)", async () => {
        db.rows("orders").push(order(), order({ id: SECOND, order_id: "1002" }));
        await post(from("7700000000", { id: "t-1", message: "تأكيد" }));
        for (const id of [ORDER, SECOND]) expect(find(id)).toMatchObject({ status: "contacted", attention_reasons: ["reply_wrote"] });
        expect(bell()).toHaveLength(1);
    });

    it("the message the customer replied to says which of two orders it is (D9)", async () => {
        db.rows("orders").push(order(), order({ id: SECOND, order_id: "1002" }));
        db.rows("whatsapp_logs").push({ direction: "outbound", tenant_id: HOME, order_uuid: SECOND, interakt_message_id: "sent-2" });
        await post(from("7700000000", { id: "t-1", message: "تأكيد", context: { id: "sent-2" } }));
        expect([find(ORDER).status, find(SECOND).status]).toEqual(["contacted", "confirmed"]);
    });

    it("one press reported twice, the second time without its order, confirms one order (D9)", async () => {
        db.rows("orders").push(order(), order({ id: SECOND, order_id: "1002" }));
        await post(press("تأكيد الطلب", ORDER));
        await post(press("تأكيد الطلب", null));
        expect([find(ORDER).status, find(SECOND).status]).toEqual(["confirmed", "contacted"]);
        expect(find(SECOND).needs_attention).toBe(false);
    });

    it("an answer on a merged order's message reaches the order that was kept (D10)", async () => {
        db.rows("orders").push(order({ is_archived: true }), order({ id: SECOND, order_id: "1002" }));
        db.rows("order_merge_log").push({ tenant_id: HOME, archive_order_id: ORDER, keep_order_id: SECOND, undone_at: null });
        await post(press("إلغاء الطلب", ORDER));
        expect(find(SECOND)).toMatchObject({ status: "contacted", attention_reasons: ["reply_wrote"] });
        expect(inbound()).toMatchObject([{ order_uuid: SECOND, payload: { reply_text: "إلغاء الطلب" } }]);
        expect(bell()).toHaveLength(1);
    });
});
