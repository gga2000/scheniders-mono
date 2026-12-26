import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@scheniders/supabase";
import { basketOrderKey, basketSchema } from "@scheniders/shared/basket-link";
import { fakeServiceClient, type FakeCall, type FakeResult } from "@/lib/testing/fake-service-client";

vi.mock("@/lib/storefront-address", () => ({ loadStorefrontAddress: async () => "https://shop.example" }));

import { renewBasketLink, sendBasketLink } from "./basket-links";

const NOW = Date.parse("2026-12-25T09:00:00Z");
const TENANT = "99999999-9999-4999-8999-999999999999";
const ID = "44444444-4444-4444-8444-444444444444";
const ENVOY = "11111111-1111-4111-8111-111111111111";
const asked = { tenantId: TENANT, id: ID, host: "app.example", now: NOW };

const product = { id: ENVOY, name: "عطر انفوي بلو", display_name: "انفوي بلو", price: 29_750, image_url: null, tag_color: null, is_archived: false, is_filler: false, is_supply: false, stock_quantity: 5, reserved_quantity: 0, open_box_quantity: 0 };
const form = {
    v: 1, savedAt: NOW, idempotencyKey: ID, orderType: "delivery", takeKind: "staff", takenBy: "", takePricing: "free",
    form: { customer_name: "زينب", phone: "07701234567", items: [{ product_id: ENVOY, name: "انفوي", price: 29_750, quantity: 2 }] },
    discount: 0, deliveryFee: 5_000, includeDeliveryFee: false, pickedCreatedAt: null,
};

/** The shop's tables; `answers` overrides a table, or one write of it. */
function shop(answers: Record<string, (call: FakeCall) => FakeResult> = {}, functions: Record<string, unknown> = {}) {
    const usual: Record<string, (call: FakeCall) => FakeResult> = {
        products: () => ({ data: [product] }),
        product_variants: () => ({ data: [] }),
        orders: () => ({ data: null }),
        tenants: () => ({ data: { locale: "ar" } }),
        basket_links: (call) => ({ data: { id: ID, code: (call.payload as { code?: string }).code ?? "kept234567", expires_at: "2026-12-28T09:00:00Z" } }),
    };
    const fake = fakeServiceClient((call) => (answers[`${call.table}.${call.op}`] ?? answers[call.table] ?? usual[call.table])(call), { rpc: (name) => ({ data: functions[name] }) });
    return { ...fake, db: fake.client as unknown as SupabaseClient<Database>, writes: () => fake.calls.filter((call) => call.op !== "select") };
}
const send = (db: SupabaseClient<Database>, credit = 0) => sendBasketLink(db, { ...asked, userId: "user-1", form, credit });
const filters = (call: FakeCall) => call.filters.map(({ method, args }) => [method, ...args]);

const fetched = vi.fn(async (_url: string) => new Response("ok"));
beforeEach(() => {
    fetched.mockClear();
    vi.stubGlobal("fetch", fetched);
});

describe("sending a basket", () => {
    it("saves the form under its own id and answers with the link, the picture and the message", async () => {
        const { db, writes } = shop();
        const result = await send(db);
        const [saved] = writes();
        const payload = saved.payload as { code: string; basket: unknown };
        expect(saved).toMatchObject({ table: "basket_links", op: "insert", payload: { id: ID, tenant_id: TENANT, created_by: "user-1", customer_name: "زينب", phone: "07701234567", total: 59_500, expires_at: "2026-12-28T09:00:00.000Z" } });
        expect(basketSchema.parse(payload.basket).lines).toHaveLength(1);

        const url = `https://shop.example/b/${payload.code}`;
        expect(result).toMatchObject({ ok: true, basket: { url, title: "سلتك جاهزة: 59,500 د.ع", line: "انفوي بلو، التوصيل مجاني", phone: "07701234567", message: expect.stringMatching(new RegExp(`${url}$`)) } });
        // WhatsApp reads both the moment the chat opens.
        expect(fetched.mock.calls.map(([asked]) => asked)).toEqual([url, expect.stringContaining(`https://shop.example/share-picture/basket/${payload.code}/`)]);
    });

    it("costs what the window says, the customer's credit off it", async () => {
        const { db, writes } = shop();
        expect(await send(db, 5_000)).toMatchObject({ ok: true, basket: { title: "سلتك جاهزة: 54,500 د.ع" } });
        expect(writes()[0]).toMatchObject({ payload: { total: 54_500, basket: { credit: 5_000 } } });
    });

    it("keeps the link when the same form is sent again", async () => {
        const { db, writes } = shop({ "basket_links.insert": () => ({ data: null, error: { code: "23505", message: "taken" } }) });
        expect(await send(db)).toMatchObject({ ok: true, basket: { url: "https://shop.example/b/kept234567" } });
        expect(filters(writes()[1])).toEqual(expect.arrayContaining([["eq", "id", ID], ["eq", "tenant_id", TENANT], ["is", "ordered_at", null]]));
    });

    it("stops when an order was already made with this form or this basket", async () => {
        const { db, calls, writes } = shop({ orders: () => ({ data: { id: "order-1", order_id: "1261225001" } }) });
        expect(await send(db)).toEqual({ ok: false, reason: "ordered", order: { id: "order-1", number: "1261225001" } });
        expect(filters(calls.find((call) => call.table === "orders") as FakeCall)).toContainEqual(["in", "idempotency_key", [ID, basketOrderKey(ID)]]);
        expect(writes()).toEqual([]);
    });

    it("stops when the customer orders it while it is being sent again", async () => {
        const { db } = shop({ "basket_links.insert": () => ({ data: null, error: { code: "23505", message: "taken" } }), "basket_links.update": () => ({ data: null }) });
        expect(await send(db)).toEqual({ ok: false, reason: "ordered", order: null });
    });

    it("sells nothing of another shop: its products are read in this shop only", async () => {
        const { db, calls, writes } = shop({ products: () => ({ data: [] }) });
        expect(await send(db)).toEqual({ ok: false, reason: "invalid" });
        expect(filters(calls.find((call) => call.table === "products") as FakeCall)).toContainEqual(["eq", "tenant_id", TENANT]);
        expect(writes()).toEqual([]);
    });

    it("still sends when the store is slow to draw the page", async () => {
        fetched.mockRejectedValueOnce(new DOMException("too slow", "TimeoutError"));
        const warned = vi.spyOn(console, "warn").mockImplementation(() => undefined);
        expect(await send(shop().db)).toMatchObject({ ok: true });
        expect(warned).toHaveBeenCalledOnce();
    });
});

describe("reminding of a basket", () => {
    const basket = {
        v: 1, discount: 0, credit: 0, delivery_fee: 0,
        lines: [{ product_id: ENVOY, variant_id: null, name: "انفوي", variant_name: null, price: 25_000, quantity: 1, follows_price: true, tracks_stock: true, open_box: false, note: null, unit: null, unit_step: null, image_url: null, tag_color: null }],
        order: { customer_name: null, phone: "07701234567", secondary_phone: null, governorate_code: null, address_details: null, notes: null, internal_notes: null, source: "whatsapp", payment_status: "cod", delivery_slot: null, is_gift: false, prime_district: null, scheduled_date: null, is_test: false },
    };
    const kept = (ordered_at: string | null = null) => ({ data: { id: ID, code: "kept234567", basket, ordered_at, expires_at: "2026-12-28T09:00:00Z" } });

    it("gives the same link three more days, at today's price", async () => {
        const { db, writes } = shop({ basket_links: () => kept() });
        expect(await renewBasketLink(db, asked)).toMatchObject({ ok: true, basket: { url: "https://shop.example/b/kept234567", title: "سلتك جاهزة: 29,750 د.ع", message: expect.stringContaining("بانتظارك") } });
        expect(writes()[0]).toMatchObject({ op: "update", payload: { total: 29_750, expires_at: "2026-12-28T09:00:00.000Z" } });
    });

    it("takes off no more credit than waits on the number now", async () => {
        const { db, rpcCalls } = shop({ basket_links: () => ({ data: { ...kept().data, basket: { ...basket, credit: 5_000 } } }) }, { customer_credit_left: 2_000 });
        expect(await renewBasketLink(db, asked)).toMatchObject({ ok: true, basket: { title: "سلتك جاهزة: 27,750 د.ع" } });
        expect(rpcCalls).toEqual([{ name: "customer_credit_left", args: { _tenant_id: TENANT, _phone: "07701234567" } }]);
    });

    it("does not send a basket that sold out, or one already ordered", async () => {
        const soldOut = shop({ basket_links: () => kept(), products: () => ({ data: [{ ...product, stock_quantity: 0 }] }) });
        expect(await renewBasketLink(soldOut.db, asked)).toEqual({ ok: false, reason: "gone" });
        const ordered = shop({ basket_links: () => kept("2026-12-25T08:00:00Z") });
        expect(await renewBasketLink(ordered.db, asked)).toEqual({ ok: false, reason: "ordered", order: null });
        expect([...soldOut.writes(), ...ordered.writes()]).toEqual([]);
    });
});
