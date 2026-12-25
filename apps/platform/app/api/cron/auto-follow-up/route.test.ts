import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { MemoryRow } from "@/lib/__fixtures__/memory-supabase";

const ORDER = "aaaaaaaa-0000-4000-8000-000000000001";
const SHOP = "22222222-2222-4222-8222-222222222222";

const H = vi.hoisted(() => ({
    db: null as import("@/lib/__fixtures__/memory-supabase").MemorySupabase | null,
    send: vi.fn(),
    schedule: vi.fn(async () => true),
    flag: vi.fn(async () => {}),
    inside: true,
    signed: true,
}));

vi.mock("@/lib/supabase-server", async () => {
    const { MemorySupabase } = await import("@/lib/__fixtures__/memory-supabase");
    const db = new MemorySupabase();
    H.db = db;
    return { createSupabaseServiceClient: () => db.client() };
});
vi.mock("@/lib/env", () => ({ env: { QSTASH_CURRENT_SIGNING_KEY: "a", QSTASH_NEXT_SIGNING_KEY: "b" } }));
vi.mock("@/lib/qstash-verify", () => ({ verifyQstashCallback: async () => { if (!H.signed) throw new Error("bad signature"); } }));
vi.mock("@/lib/interakt", () => ({
    sendTemplateMessage: H.send,
    nothingToDiscount: (o: { payment_status?: string; price: number }) => o.payment_status === "paid" || o.price <= 0,
    TEMPLATE_NAMES: { confirmation: "c", reminder: "r", discount: "d" },
}));
vi.mock("@/lib/follow-up-schedule", () => ({ scheduleFollowUpInWindow: H.schedule }));
vi.mock("@/lib/follow-up-window", async (original) => ({ ...(await original<typeof import("@/lib/follow-up-window")>()), isInsideWindow: () => H.inside }));
vi.mock("@/lib/whatsapp-error-handler", () => ({ flagOrderForWhatsAppFailure: H.flag }));

import { createSupabaseServiceClient } from "@/lib/supabase-server";
import { POST } from "./route";

createSupabaseServiceClient();
const db = H.db!;

function order(values: MemoryRow = {}) {
    db.rows("orders").push({
        id: ORDER, order_id: "1001", tenant_id: SHOP, status: "contacted", contact_count: 1, phone: "07700000000",
        price: 29750, payment_status: "cod", is_test: false, deleted_at: null, is_archived: false, version: 1,
        created_at: "2026-12-06T10:00:00Z", ...values,
    });
}
const find = () => db.rows("orders")[0];
const run = async (templateType: string) => {
    const res = await POST(new Request("https://app.example.com/api/cron/auto-follow-up", { method: "POST", headers: { "upstash-signature": "s" }, body: JSON.stringify({ orderUuid: ORDER, templateType }) }));
    return { status: res.status, body: await res.json() };
};

beforeEach(() => {
    db.tables = { app_settings: [{ tenant_id: SHOP, key: "whatsapp_auto_send", value: { enabled: true, default_discount_percent: 10 } }] };
    db.beforeUpdate = {};
    db.rpcs = { tenant_has_feature: true };
    H.inside = true;
    H.signed = true;
    H.send.mockReset().mockResolvedValue({ success: true, messageId: "m1", templateName: "order_reminder_v3" });
    H.schedule.mockReset().mockResolvedValue(true);
    db.errors = {};
    H.flag.mockClear();
    vi.spyOn(console, "log").mockImplementation(() => {});
    vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

describe("auto follow-up", () => {
    it("refuses a call QStash did not sign", async () => {
        H.signed = false;
        order();
        expect((await run("reminder")).status).toBe(401);
        expect(H.send).not.toHaveBeenCalled();
    });

    it.each(["reminder", "discount"])("sends no %s to a customer who wrote back, until staff message them again", async (kind) => {
        order({ last_contacted_at: "2026-12-06T10:00:00Z", contact_count: kind === "discount" ? 2 : 1 });
        db.rows("whatsapp_logs").push({ id: "l1", tenant_id: SHOP, order_uuid: ORDER, direction: "inbound", created_at: "2026-12-06T11:00:00Z" });
        expect((await run(kind)).body).toMatchObject({ skipped: true, reason: "customer_answered" });
        expect(H.send).not.toHaveBeenCalled();
        find().last_contacted_at = "2026-12-06T12:00:00Z";
        expect((await run(kind)).body.reason).not.toBe("customer_answered");
    });

    it("sends the reminder once, counts it and queues the discount", async () => {
        order();
        expect((await run("reminder")).body).toMatchObject({ success: true, newContactCount: 2 });
        expect(find()).toMatchObject({ contact_count: 2, last_followup_type: "reminder" });
        expect(H.schedule).toHaveBeenCalledWith(expect.objectContaining({ templateType: "discount" }));
        expect((await run("reminder")).body).toMatchObject({ reason: "already_sent" });
        expect(H.send).toHaveBeenCalledTimes(1);
    });

    it("keeps the discount's promise with the message", async () => {
        const offer = { order_price: 29750, order_discount: 0, delivery_fee: 0, offered_price: 26775 };
        H.send.mockResolvedValue({ success: true, offer });
        order({ contact_count: 2 });
        await run("discount");
        expect(db.rows("whatsapp_logs")).toMatchObject([{ status: "sent", payload: { source: "auto_follow_up", templateType: "discount", offer } }]);
    });

    it.each([
        ["trashed", { deleted_at: "2026-12-06T14:13:00Z" }, "trashed_or_archived"],
        ["archived", { is_archived: true }, "trashed_or_archived"],
        ["test", { is_test: true }, "test_order"],
        ["confirmed", { status: "confirmed" }, "status_is_confirmed"],
    ])("sends nothing for a %s order", async (_name, values, reason) => {
        order({ ...values, contact_count: 2 });
        for (const step of ["reminder", "discount"]) expect((await run(step)).body).toMatchObject({ skipped: true, reason });
        expect(H.send).not.toHaveBeenCalled();
        expect(H.schedule).not.toHaveBeenCalled();
        expect(find().contact_count).toBe(2);
    });

    it.each([["trashed", { deleted_at: "2026-12-06T14:13:00Z" }], ["archived", { is_archived: true }], ["confirmed", { status: "confirmed" }]])(
        "sends nothing when the order is %s between the read and the claim", async (_name, change) => {
            order();
            db.beforeUpdate.orders = () => Object.assign(find(), change);
            expect((await run("reminder")).body).toMatchObject({ skipped: true, reason: "already_claimed" });
            expect(H.send).not.toHaveBeenCalled();
        });

    it("sends nothing more to a number that gets no WhatsApp", async () => {
        order({ needs_attention: true, attention_reasons: ["whatsapp_undeliverable"] });
        expect((await run("reminder")).body).toMatchObject({ skipped: true, reason: "number_gets_no_whatsapp" });
        expect(H.send).not.toHaveBeenCalled();
        expect(find().contact_count).toBe(1);
    });

    it.each([["paid", { payment_status: "paid" }], ["free", { price: 0 }]])("offers no discount on a %s order", async (_name, values) => {
        order({ contact_count: 2, ...values });
        expect((await run("discount")).body).toMatchObject({ reason: "nothing_to_discount" });
        expect(H.send).not.toHaveBeenCalled();
    });

    it("waits for the store's hours", async () => {
        H.inside = false;
        order();
        expect((await run("reminder")).body).toMatchObject({ reason: "outside_window" });
        expect(H.send).not.toHaveBeenCalled();
        expect(H.schedule).toHaveBeenCalledTimes(1);
    });

    it("a read that fails after the claim gives the claim back, flags the order and asks QStash to try again", async () => {
        H.send.mockRejectedValue(new Error("db down"));
        order();
        expect((await run("reminder")).status).toBe(500);
        expect(find().contact_count).toBe(1);
        expect(H.flag).toHaveBeenCalledWith(ORDER, expect.objectContaining({ success: false, error: "db down" }), "1001", "07700000000");
    });

    it.each(["orders", "app_settings"])("asks QStash to try again when reading %s fails, unsent and unclaimed", async (table) => {
        order();
        db.errors[table] = { message: "timeout" };
        expect((await run("reminder")).status).toBe(500);
        expect(H.send).not.toHaveBeenCalled();
        expect(find().contact_count).toBe(1);
    });

    it("asks QStash to try again when a message held for the store's hours could not be queued", async () => {
        H.inside = false;
        H.schedule.mockResolvedValue(false);
        order();
        expect((await run("reminder")).status).toBe(500);
        expect(H.send).not.toHaveBeenCalled();
    });

    it("keeps the claim when the message may have gone out", async () => {
        H.send.mockResolvedValue({ success: false, error: "timed out", maybeSent: true });
        order();
        expect(await run("reminder")).toMatchObject({ status: 200, body: { reason: "send_outcome_unknown" } });
        expect(find().contact_count).toBe(2);
    });

    it("a refused send gives back the count and the last contact time", async () => {
        H.send.mockResolvedValue({ success: false, error: "refused" });
        order({ last_contacted_at: "2026-12-06T10:00:00Z" });
        expect((await run("reminder")).status).toBe(500);
        expect(find()).toMatchObject({ contact_count: 1, last_contacted_at: "2026-12-06T10:00:00Z" });
    });

    it("logs a refused send, and keeps the count staff raised meanwhile", async () => {
        order();
        H.send.mockImplementation(async () => {
            find().contact_count = 3;
            return { success: false, error: "no balance", statusCode: 402 };
        });
        expect((await run("reminder")).status).toBe(500);
        expect(find().contact_count).toBe(3);
        expect(db.rows("whatsapp_logs")).toMatchObject([{ status: "failed", tenant_id: SHOP, payload: { error: "no balance", statusCode: 402 } }]);
    });
});
