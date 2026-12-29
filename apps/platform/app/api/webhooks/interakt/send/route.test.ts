import { describe, it, expect, vi, beforeEach } from "vitest";

const state = vi.hoisted(() => ({
    canEdit: true as boolean,
    db: null as import("@/lib/__fixtures__/memory-supabase").MemorySupabase | null,
}));

vi.mock("@/lib/supabase-server", async () => {
    const { MemorySupabase } = await import("@/lib/__fixtures__/memory-supabase");
    const db = new MemorySupabase();
    state.db = db;
    return {
        verifyAccessToken: vi.fn(async () => ({ user: { id: "u1", email: "a@b.c" }, error: null })),
        createSupabaseServiceClient: () => db.client(),
        createSupabaseServerClientWithToken: () => ({ ...db.client(), rpc: async () => ({ data: state.canEdit, error: null }) }),
    };
});
vi.mock("@/lib/auth/resolve-active-tenant", () => ({
    resolveActiveTenant: vi.fn(async () => ({ ok: true, tenantId: "t1", role: "employee", platformAdmin: false })),
}));
vi.mock("@/lib/rate-limit", () => ({
    consumeRateLimit: vi.fn(async () => ({ allowed: true, remaining: 1, resetAt: null, retryAfterSeconds: 0 })),
    rateLimitHeaders: () => ({}),
}));
vi.mock("@/lib/interakt", () => ({
    sendTemplateMessage: vi.fn(async () => ({ success: true, messageId: "m1" })),
    nothingToDiscount: (o: { payment_status?: string; price: number }) => o.payment_status === "paid" || o.price <= 0,
    TEMPLATE_NAMES: { confirmation: "c", reminder: "r", discount: "d" },
}));
vi.mock("@/lib/whatsapp-error-handler", () => ({
    flagOrderForWhatsAppFailure: vi.fn(),
    clearWhatsAppFailureFlags: vi.fn(),
}));
vi.mock("@/lib/follow-up-schedule", () => ({ scheduleFollowUpAfterConfirmation: vi.fn() }));

import { createSupabaseServiceClient } from "@/lib/supabase-server";
import { POST } from "./route";
import { sendTemplateMessage } from "@/lib/interakt";
import { consumeRateLimit } from "@/lib/rate-limit";

createSupabaseServiceClient();
const db = state.db!;
const order = () => db.rows("orders")[0];
const send = (extra: Record<string, unknown> = {}) => POST(req({ order: { id: ORDER_ID }, ...extra }) as never);

const ORDER_ID = "11111111-1111-4111-8111-111111111111";

function req(body: unknown, auth = "Bearer tok"): Request {
    const headers: Record<string, string> = { "content-type": "application/json" };
    if (auth) headers.Authorization = auth;
    return new Request("http://x/api/webhooks/interakt/send", { method: "POST", headers, body: JSON.stringify(body) });
}

beforeEach(() => {
    vi.clearAllMocks();
    state.canEdit = true;
    db.errors = {};
    db.beforeUpdate = {};
    db.tables = { orders: [{ id: ORDER_ID, order_id: "1001", tenant_id: "t1", phone: "07700000000", status: "new", price: 25000, contact_count: 2 }] };
    vi.spyOn(console, "log").mockImplementation(() => {});
    vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("POST /api/webhooks/interakt/send", () => {
    it("401s without a token and sends nothing", async () => {
        const res = await POST(req({ order: { id: ORDER_ID } }, "") as never);
        expect(res.status).toBe(401);
        expect(sendTemplateMessage).not.toHaveBeenCalled();
    });

    it("403s a viewer (no orders.edit) before charging the meter, and sends nothing", async () => {
        state.canEdit = false;
        const res = await POST(req({ order: { id: ORDER_ID } }) as never);
        expect(res.status).toBe(403);
        expect(consumeRateLimit).not.toHaveBeenCalled();
        expect(sendTemplateMessage).not.toHaveBeenCalled();
    });

    it("refuses a custom price above the order total", async () => {
        const res = await POST(req({ order: { id: ORDER_ID }, templateType: "discount", customPrice: 30000 }) as never);
        expect(res.status).toBe(400);
        expect(sendTemplateMessage).not.toHaveBeenCalled();
    });

    it("refuses an out-of-range discount", async () => {
        const res = await POST(req({ order: { id: ORDER_ID }, templateType: "discount", discountPercent: 500 }) as never);
        expect(res.status).toBe(400);
        expect(sendTemplateMessage).not.toHaveBeenCalled();
    });

    it("meters per store and reads the order only inside the caller's store", async () => {
        const res = await POST(req({ order: { id: ORDER_ID } }) as never);
        expect(res.status).toBe(200);
        expect(consumeRateLimit).toHaveBeenCalledWith("wa-manual-send:t1", 120, 3600);

        order().tenant_id = "t2";
        expect((await send()).status).toBe(404);
        expect(sendTemplateMessage).toHaveBeenCalledTimes(1);
    });

    it("refuses (503) when the meter is down", async () => {
        vi.mocked(consumeRateLimit).mockResolvedValueOnce({
            allowed: true, remaining: 1, resetAt: null, retryAfterSeconds: 0, error: "db down",
        } as never);
        const res = await POST(req({ order: { id: ORDER_ID } }) as never);
        expect(res.status).toBe(503);
        expect(sendTemplateMessage).not.toHaveBeenCalled();
    });

    it.each(["new", "no_response", "pending_checkout", "suspended"])("moves a %s order to contacted", async (status) => {
        order().status = status;
        expect(await (await send()).json()).toMatchObject({ success: true, movedToContacted: true });
        expect(order()).toMatchObject({ status: "contacted", contact_count: 3 });
        expect(db.rows("order_status_history")).toMatchObject([{ from_status: status, to_status: "contacted" }]);
    });

    it.each(["contacted", "confirmed", "in_transit", "delivered", "completed", "rejected", "cancelled"])("never moves a %s order back, and still counts the message", async (status) => {
        order().status = status;
        expect(await (await send({ templateType: "reminder" })).json()).toMatchObject({ success: true, movedToContacted: false });
        expect(order()).toMatchObject({ status, contact_count: 3 });
        expect(order().last_contacted_at).toBeTruthy();
        expect(db.rows("order_status_history")).toHaveLength(0);
    });

    it.each([["trashed", { deleted_at: "2026-12-06T14:13:00Z" }], ["archived", { is_archived: true }]])("422s a %s order", async (_name, values) => {
        Object.assign(order(), values);
        expect((await send()).status).toBe(422);
        expect(sendTemplateMessage).not.toHaveBeenCalled();
    });

    it.each([["paid", { payment_status: "paid" }], ["free", { price: 0 }]])("422s a discount on a %s order", async (_name, values) => {
        Object.assign(order(), values);
        expect((await send({ templateType: "discount" })).status).toBe(422);
        expect(sendTemplateMessage).not.toHaveBeenCalled();
    });

    it("keeps the discount's promise with the message", async () => {
        const offer = { order_price: 25000, order_discount: 0, delivery_fee: 0, offered_price: 22500 };
        vi.mocked(sendTemplateMessage).mockResolvedValueOnce({ success: true, messageId: "m1", offer });
        await send({ templateType: "discount", discountPercent: 10 });
        expect(db.rows("whatsapp_logs")).toMatchObject([{ payload: { templateType: "discount", offer } }]);
    });

    it("sends one reminder when two people, or a person and the job, press at once", async () => {
        order().status = "contacted";
        const answers = await Promise.all([send({ templateType: "reminder" }), send({ templateType: "reminder" })]);
        expect(answers.map((r) => r.status).sort()).toEqual([200, 409]);
        expect(sendTemplateMessage).toHaveBeenCalledTimes(1);
        expect(order().contact_count).toBe(3);
        // The same message again right after is a repeat; a minute later, or to the second number, it is not.
        expect((await send({ templateType: "reminder" })).status).toBe(409);
        order().secondary_phone = "07800000000";
        expect((await send({ templateType: "reminder", overridePhone: "07800000000" })).status).toBe(200);
        order().last_followup_at = new Date(Date.now() - 120_000).toISOString();
        expect((await send({ templateType: "reminder" })).status).toBe(200);
    });

    it("409s a reminder the job counted between the read and the send", async () => {
        order().status = "contacted";
        db.beforeUpdate.orders = () => { order().contact_count = 3; };
        expect((await send({ templateType: "reminder" })).status).toBe(409);
        expect(sendTemplateMessage).not.toHaveBeenCalled();
    });

    it("gives the count back when the reminder was refused, and keeps it when it may have gone out", async () => {
        Object.assign(order(), { status: "contacted", contact_count: null });
        vi.mocked(sendTemplateMessage).mockResolvedValueOnce({ success: false, error: "no" });
        expect((await send({ templateType: "reminder" })).status).toBe(500);
        expect(order()).toMatchObject({ contact_count: null, last_contacted_at: null });
        vi.mocked(sendTemplateMessage).mockResolvedValueOnce({ success: false, error: "no", maybeSent: true });
        expect((await send({ templateType: "reminder" })).status).toBe(500);
        expect(order().contact_count).toBe(1);
    });

    it("409s while the automatic confirmation is running, and sends once it is stale", async () => {
        order().confirmation_dispatched_at = new Date().toISOString();
        expect((await send()).status).toBe(409);
        expect(sendTemplateMessage).not.toHaveBeenCalled();
        order().confirmation_dispatched_at = new Date(Date.now() - 120_000).toISOString();
        expect((await send()).status).toBe(200);
    });

    it("409s when the automatic send takes the claim first", async () => {
        db.beforeUpdate.orders = () => { order().confirmation_dispatched_at = new Date().toISOString(); };
        expect((await send()).status).toBe(409);
        expect(sendTemplateMessage).not.toHaveBeenCalled();
    });

    it.each(["refused", "thrown"])("frees the claim when the send is %s", async (how) => {
        if (how === "refused") vi.mocked(sendTemplateMessage).mockResolvedValueOnce({ success: false, error: "no" });
        else vi.mocked(sendTemplateMessage).mockRejectedValueOnce(new Error("no"));
        expect((await send()).status).toBe(500);
        expect(order()).toMatchObject({ status: "new", confirmation_dispatched_at: null });
    });
});
