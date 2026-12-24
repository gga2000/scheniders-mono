import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { hasFeature, type PlanFeature } from "@scheniders/shared/plan-features";

/*
 * Regression test for the "NEW app isn't sending" bug.
 *
 * triggerImmediateConfirmation used to fire an internal HTTP fetch to
 * /api/webhooks/interakt/dispatch-event using NEXT_PUBLIC_SITE_URL. When that
 * env var was missing it fell back to the protected VERCEL_URL → 401 → the send
 * failed silently (no message, no log). The dispatch now runs IN-PROCESS, so
 * these tests assert: (1) it sends without any HTTP self-call, and (2) the
 * notFound / auto-send-disabled branches behave correctly.
 */

const H = vi.hoisted(() => ({
    send: vi.fn(),
    flag: vi.fn(async () => {}),
    plan: "growth",
    db: null as import("@/lib/__fixtures__/memory-supabase").MemorySupabase | null,
}));

vi.mock("@/lib/supabase-server", async () => {
    const { MemorySupabase } = await import("@/lib/__fixtures__/memory-supabase");
    const db = new MemorySupabase();
    H.db = db;
    return {
        createSupabaseServiceClient: () => ({
            ...db.client(),
            // The database's answer (tenant_has_feature) for the plans as shipped: automatic WhatsApp is a Team tool.
            rpc: async (fn: string, args: { p_key: string }) => ({
                data: fn === "tenant_has_feature" ? hasFeature({ plan: H.plan, status: "active" }, args.p_key as PlanFeature) : null,
                error: null,
            }),
        }),
    };
});

vi.mock("@/lib/interakt", () => ({
    sendTemplateMessage: H.send,
    TEMPLATE_NAMES: { confirmation: "new_cod_order_confirm", reminder: "v2_order_reminder", discount: "v2order_discount_offer" },
}));

vi.mock("@/lib/whatsapp-error-handler", () => ({
    flagOrderForWhatsAppFailure: H.flag,
    clearWhatsAppFailureFlags: vi.fn(async () => {}),
}));

import { createSupabaseServiceClient } from "@/lib/supabase-server";
import { triggerImmediateConfirmation, dispatchWhatsAppEvent } from "./whatsapp-dispatcher";

const fetchSpy = vi.fn();
createSupabaseServiceClient();
const db = H.db!;
let setting: Record<string, unknown>;
const order = () => db.rows("orders")[0];

beforeEach(() => {
    H.send.mockReset();
    H.send.mockResolvedValue({ success: true, messageId: "m1" });
    H.flag.mockClear();
    H.plan = "growth";
    setting = { enabled: true, confirmation_enabled: true };
    db.errors = {};
    db.beforeUpdate = {};
    db.tables = {
        app_settings: [{ tenant_id: "t1", key: "whatsapp_auto_send", value: setting }],
        orders: [{
            id: "uuid-1",
            tenant_id: "t1",
            order_id: "7209",
            customer_name: "محمد حسن",
            phone: "07728790786",
            items: [{ name: "انفوي", quantity: 1, price: 34750 }],
            price: 34750,
            status: "new",
        }],
    };
    vi.spyOn(console, "log").mockImplementation(() => {});
    vi.spyOn(console, "error").mockImplementation(() => {});
    fetchSpy.mockReset();
    vi.stubGlobal("fetch", fetchSpy);
});

afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
});

describe("whatsapp-dispatcher in-process dispatch", () => {
    it("triggerImmediateConfirmation sends WITHOUT any HTTP self-call", async () => {
        await triggerImmediateConfirmation("uuid-1", "07728790786");
        expect(H.send).toHaveBeenCalledTimes(1);
        expect(fetchSpy).not.toHaveBeenCalled(); // regression guard: no self-fetch
    });

    it("reports notFound for a missing order and does not send", async () => {
        db.tables.orders = [];
        const r = await dispatchWhatsAppEvent({ orderId: "missing" });
        expect(r.notFound).toBe(true);
        expect(H.send).not.toHaveBeenCalled();
    });

    it("skips (no send) when auto-send is disabled", async () => {
        setting.enabled = false;
        const r = await dispatchWhatsAppEvent({ orderId: "uuid-1" });
        expect(r.skipped).toBe(true);
        expect(H.send).not.toHaveBeenCalled();
    });

    it("sends nothing for a shop on Start: automatic WhatsApp is a Team tool, whatever its switch says", async () => {
        H.plan = "starter";
        const r = await dispatchWhatsAppEvent({ orderId: "uuid-1" });
        expect(r.skipped).toBe(true);
        expect(H.send).not.toHaveBeenCalled();
    });

    it("skips the confirmation when the shop switched it off, with the main switch on", async () => {
        setting.confirmation_enabled = false;
        const r = await dispatchWhatsAppEvent({ orderId: "uuid-1", templateType: "confirmation" });
        expect(r.skipped).toBe(true);
        expect(H.send).not.toHaveBeenCalled();
    });

    it("attributes the automatic send to the bot, so the card does not show a contacted order with nobody behind it", async () => {
        await dispatchWhatsAppEvent({ orderId: "uuid-1" });
        expect(order()).toMatchObject({
            status: "contacted",
            contact_count: 1,
            last_followup_by_name: "الإرسال التلقائي",
            last_followup_by_avatar: "bot",
            last_followup_type: "confirmation",
        });
        expect(typeof order().last_followup_at).toBe("string");
    });

    it.each([["trashed", { deleted_at: "2026-12-06T14:13:00Z" }], ["archived", { is_archived: true }]])("sends nothing for a %s order", async (_name, values) => {
        Object.assign(order(), values);
        expect(await dispatchWhatsAppEvent({ orderId: "uuid-1" })).toEqual({ success: true, skipped: true });
        expect(H.send).not.toHaveBeenCalled();
    });

    it("counts the message without taking the order back when it moved on while it was sent", async () => {
        db.beforeUpdate.orders = () => { order().status = "in_transit"; };
        await dispatchWhatsAppEvent({ orderId: "uuid-1" });
        expect(order()).toMatchObject({ status: "in_transit", contact_count: 1 });
        expect(order().last_contacted_at).toBeTruthy();
        expect(db.rows("order_status_history")).toHaveLength(0);
    });

    it.each(["orders", "app_settings"])("flags the order when reading %s fails, since its one confirmation is already claimed", async (table) => {
        db.errors[table] = { message: "timeout" };
        expect(await dispatchWhatsAppEvent({ orderId: "uuid-1" })).toMatchObject({ success: false, retry: true });
        expect(H.send).not.toHaveBeenCalled();
        expect(H.flag).toHaveBeenCalledWith("uuid-1", expect.objectContaining({ success: false }), expect.anything(), expect.anything());
    });

    it("flags and logs the order when the send throws before anything goes out", async () => {
        H.send.mockRejectedValue(new Error("wallet read failed"));
        expect(await dispatchWhatsAppEvent({ orderId: "uuid-1" })).toEqual({ success: false, retry: true, error: "wallet read failed" });
        expect(H.flag).toHaveBeenCalledTimes(1);
        expect(db.rows("whatsapp_logs")).toMatchObject([{ status: "failed", order_uuid: "uuid-1" }]);
        expect(order().status).toBe("new");
    });

    it("does not ask for a retry once Interakt was called: the message may be on its way", async () => {
        H.send.mockResolvedValue({ success: false, error: "timed out", maybeSent: true });
        expect(await dispatchWhatsAppEvent({ orderId: "uuid-1" })).toEqual({ success: false, error: "timed out" });
    });

    it("does not ask for a retry when the message went out but could not be recorded", async () => {
        db.beforeUpdate.orders = () => { db.errors.orders = { message: "timeout" }; };
        expect((await triggerImmediateConfirmation("uuid-1")).retry).toBeUndefined();
        expect(H.send).toHaveBeenCalledTimes(1);
    });
});
