import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { MemoryRow } from "@/lib/__fixtures__/memory-supabase";

/*
 * The shared address: no shop in the URL, so the order names it. What a reply
 * does is lib/interakt-reply, tested through the per-shop address
 * ([tenantId]/route.test.ts); this pins the secret, the scope and the stamping.
 */

const SHOP_A = "77777777-7777-4777-8777-777777777777";
const SHOP_B = "66666666-6666-4666-8666-666666666666";
const ORDER = "88888888-8888-4888-8888-888888888888";
const ORDER_B = "99999999-9999-4999-8999-999999999999";

const state = vi.hoisted(() => ({
    allowed: [] as string[],
    db: null as import("@/lib/__fixtures__/memory-supabase").MemorySupabase | null,
}));

vi.mock("@/lib/env", () => ({ env: { INTERAKT_WEBHOOK_SECRET: "legacy-secret" } }));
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

const order = (values: MemoryRow): MemoryRow => ({
    order_id: "1001", status: "contacted", phone: "07700000000", items: [], price: 20000, version: 1,
    attention_reasons: null, needs_attention: false, deleted_at: null, is_archived: false, created_at: new Date().toISOString(), ...values,
});

const post = (body: unknown, secret = "legacy-secret") =>
    POST(new NextRequest("https://app.example.com/api/webhooks/interakt", { method: "POST", headers: { "x-webhook-secret": secret }, body: JSON.stringify(body) }));

const press = (button: string, callback: string | null) => ({
    type: "message_api_clicked",
    data: { customer: { phone_number: "7700000000", country_code: "+964" }, message: { button_text: button, ...(callback ? { context: { callback_data: callback } } : {}) } },
});

const find = (id: string) => db.rows("orders").find((o) => o.id === id)!;

beforeEach(() => {
    db.tables = {};
    db.beforeUpdate = {};
    state.allowed = [SHOP_A, SHOP_B];
    db.rows("orders").push(order({ id: ORDER, tenant_id: SHOP_A }));
    vi.spyOn(console, "info").mockImplementation(() => {});
    vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

describe("POST /api/webhooks/interakt", () => {
    it("stamps the order's tenant on the history and inbound-log rows (NEW-P1-17)", async () => {
        expect((await post(press("تأكيد ✅", ORDER))).status).toBe(200);
        expect(db.rows("order_status_history")).toMatchObject([{ order_id: ORDER, to_status: "confirmed", tenant_id: SHOP_A }]);
        expect(db.rows("whatsapp_logs")).toMatchObject([{ order_uuid: ORDER, direction: "inbound", tenant_id: SHOP_A }]);
    });

    it("leaves an order alone when its store is not allowed on the shared number", async () => {
        state.allowed = [SHOP_B];
        expect((await post(press("تأكيد ✅", ORDER))).status).toBe(404);
        expect(find(ORDER).status).toBe("contacted");
    });

    it("keeps staff's status when it moved while the press was handled, and keeps the press", async () => {
        db.beforeUpdate.orders = () => { find(ORDER).status = "confirmed"; };
        expect((await post(press("إلغاء", ORDER))).status).toBe(200);
        expect(find(ORDER)).toMatchObject({ status: "confirmed", attention_reasons: ["reply_wants_cancel"] });
        expect(db.rows("order_status_history")).toHaveLength(0);
        expect(db.rows("whatsapp_logs")).toHaveLength(1);
    });

    it("refuses to guess when two shops wait on one phone, and takes the only one", async () => {
        db.rows("orders").push(order({ id: ORDER_B, tenant_id: SHOP_B }));
        await post(press("تأكيد", null));
        expect([find(ORDER), find(ORDER_B)]).toMatchObject([{ status: "contacted", attention_reasons: ["reply_wrote"] }, { status: "contacted", attention_reasons: ["reply_wrote"] }]);
        find(ORDER_B).status = "delivered";
        expect((await post(press("تأكيد", null))).status).toBe(200);
        expect(find(ORDER).status).toBe("confirmed");
    });

    it("refuses a wrong secret", async () => {
        expect((await post({}, "legacy-secreT")).status).toBe(401);
    });
});

describe("«تأكيد بالخصم» (audit OR-1)", () => {
    it("confirms at the price the offer quoted", async () => {
        Object.assign(find(ORDER), { price: 40000, discount_amount: 0, delivery_fee: 5000, payment_status: "cod" });
        db.rows("whatsapp_logs").push({
            direction: "outbound", status: "sent", tenant_id: SHOP_A, order_uuid: ORDER, interakt_message_id: "m1", created_at: "2026-12-20T10:00:00Z",
            payload: { offer: { order_price: 40000, order_discount: 0, delivery_fee: 5000, offered_price: 36000 } },
        });
        const res = await post(press("تأكيد بالخصم", ORDER));
        expect(await res.json()).toMatchObject({ success: true, new_status: "confirmed" });
        expect(find(ORDER)).toMatchObject({ status: "confirmed", price: 36000, discount_amount: 4000 });
    });
});
