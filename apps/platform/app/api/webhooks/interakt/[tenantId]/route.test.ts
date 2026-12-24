import { createHmac } from "node:crypto";
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const TENANT = "22222222-2222-4222-8222-222222222222";
const SECRET = "interakt-secret";

const state = vi.hoisted(() => ({
    env: {} as Record<string, string | undefined>,
    credentials: {} as Record<string, unknown>,
    updates: [] as Array<Record<string, unknown>>,
    inserts: [] as Array<Record<string, unknown>>,
    /** Filters the order update was conditioned on, and whether a row still matches them. */
    updateFilters: [] as Array<[string, unknown]>,
    stillContacted: true,
    /** whatsapp_logs rows the duplicate check finds. */
    seen: [] as unknown[],
    /** The order as `maybeSingle` answers it. */
    orderRow: { id: "order-uuid", order_id: "#1001" } as Record<string, unknown>,
}));

/**
 * Minimal stand-in for the service-role client: the integration lookup returns
 * the configured credentials, the order lookup returns one `contacted` order,
 * and updates are recorded so a test can tell whether the order was changed.
 */
function fakeClient() {
    return {
        from(table: string) {
            const builder = {
                select: () => builder,
                eq: () => builder,
                or: () => builder,
                order: () => builder,
                limit: () => builder,
                is: () => builder,
                neq: () => builder,
                gte: () => builder,
                not: () => builder,
                maybeSingle: async () => ({ data: state.orderRow, error: null }),
                // Awaiting the chain itself: the duplicate check on whatsapp_logs.
                then: (resolve: (value: { data: unknown[]; error: null }) => unknown) => resolve({ data: state.seen, error: null }),
                insert: async (values: Record<string, unknown>) => {
                    state.inserts.push({ table, ...values });
                    return { error: null };
                },
                update: (values: Record<string, unknown>) => {
                    state.updates.push({ table, ...values });
                    const chain = {
                        eq: (column: string, value: unknown) => {
                            state.updateFilters.push([column, value]);
                            return chain;
                        },
                        select: async () => ({ data: state.stillContacted ? [{ id: "order-uuid" }] : [], error: null }),
                    };
                    return chain;
                },
                single: async () => {
                    if (table === "tenant_integrations") {
                        return { data: { credentials: state.credentials, is_active: true }, error: null };
                    }
                    return { data: { id: "order-uuid", order_id: "#1001", status: "contacted" }, error: null };
                },
            };
            return builder;
        },
    };
}

vi.mock("@/lib/env", () => ({ env: state.env }));
vi.mock("@/lib/supabase-server", () => ({ createSupabaseServiceClient: fakeClient }));
vi.mock("@/lib/whatsapp-delivery-receipts", () => ({
    INTERAKT_DELIVERY_STATUSES: {},
    recordWhatsAppDeliveryReceipt: vi.fn(),
}));

import { POST } from "./route";

const BODY = JSON.stringify({
    type: "message_api_clicked",
    data: {
        customer: { phone_number: "7700000000", country_code: "+964" },
        message: { button_text: "تأكيد ✅", context: { callback_data: "order-uuid" } },
    },
});

function call(opts: { query?: string; headers?: Record<string, string> } = {}) {
    const url = `https://app.example.com/api/webhooks/interakt/${TENANT}${opts.query ? `?${opts.query}` : ""}`;
    return POST(
        new NextRequest(url, { method: "POST", body: BODY, headers: opts.headers }),
        { params: Promise.resolve({ tenantId: TENANT }) },
    );
}

function configure(env: Record<string, string>, credentials: Record<string, unknown>) {
    for (const k of Object.keys(state.env)) delete state.env[k];
    Object.assign(state.env, env);
    state.credentials = credentials;
}

const confirmedOrder = () => state.updates.some(u => u.table === "orders" && u.status === "confirmed");

describe("POST /api/webhooks/interakt/[tenantId] — auth", () => {
    beforeEach(() => {
        state.updates = [];
        state.inserts = [];
        state.updateFilters = [];
        state.stillContacted = true;
        vi.spyOn(console, "info").mockImplementation(() => {});
        vi.spyOn(console, "warn").mockImplementation(() => {});
        vi.spyOn(console, "error").mockImplementation(() => {});
    });
    afterEach(() => vi.restoreAllMocks());

    it("monitor: no webhook_secret configured — still confirms (today's traffic) and logs unconfigured", async () => {
        configure({ WEBHOOK_AUTH_MODE: "monitor" }, { api_key: "k" });
        const res = await call();
        expect(res.status).toBe(200);
        expect(confirmedOrder()).toBe(true);
        const warned = vi.mocked(console.warn).mock.calls.map(c => String(c[0]));
        expect(warned.some(l => l.includes(`"outcome":"unconfigured"`))).toBe(true);
    });

    it("monitor: secret configured but none presented — processes and logs missing", async () => {
        configure({ WEBHOOK_AUTH_MODE: "monitor" }, { webhook_secret: SECRET });
        const res = await call();
        expect(res.status).toBe(200);
        expect(confirmedOrder()).toBe(true);
    });

    it("with no mode set, an unsigned request is refused (default enforce)", async () => {
        configure({}, { webhook_secret: SECRET });
        const res = await call();
        expect(res.status).toBe(401);
        expect(confirmedOrder()).toBe(false);
    });

    it("monitor: a wrong token is refused and the order is untouched", async () => {
        configure({}, { webhook_secret: SECRET });
        const res = await call({ query: "token=wrong" });
        expect(res.status).toBe(401);
        expect(confirmedOrder()).toBe(false);
    });

    it("monitor: a forged Interakt-Signature is refused", async () => {
        configure({}, { webhook_secret: SECRET });
        const res = await call({ headers: { "Interakt-Signature": "sha256=deadbeef" } });
        expect(res.status).toBe(401);
        expect(confirmedOrder()).toBe(false);
    });

    it("enforce: no credential is refused", async () => {
        configure({ INTERAKT_WEBHOOK_AUTH_MODE: "enforce" }, { webhook_secret: SECRET });
        const res = await call();
        expect(res.status).toBe(401);
        expect(confirmedOrder()).toBe(false);
    });

    it("enforce: no webhook_secret configured fails closed", async () => {
        configure({ WEBHOOK_AUTH_MODE: "enforce" }, {});
        const res = await call({ query: "token=anything" });
        expect(res.status).toBe(401);
        expect(confirmedOrder()).toBe(false);
    });

    it("enforce: the correct ?token= is accepted", async () => {
        configure({ WEBHOOK_AUTH_MODE: "enforce" }, { webhook_secret: SECRET });
        const res = await call({ query: `token=${SECRET}` });
        expect(res.status).toBe(200);
        expect(confirmedOrder()).toBe(true);
    });

    it("enforce: a valid Interakt-Signature is accepted", async () => {
        configure({ WEBHOOK_AUTH_MODE: "enforce" }, { webhook_secret: SECRET });
        const sig = createHmac("sha256", SECRET).update(BODY).digest("hex");
        const res = await call({ headers: { "Interakt-Signature": `sha256=${sig}` } });
        expect(res.status).toBe(200);
        expect(confirmedOrder()).toBe(true);
    });

    it("stamps the route's tenant on the history and inbound whatsapp_logs rows (NEW-P1-17)", async () => {
        configure({ WEBHOOK_AUTH_MODE: "monitor" }, { api_key: "k" });
        await call();
        const history = state.inserts.filter(i => i.table === "order_status_history");
        const logs = state.inserts.filter(i => i.table === "whatsapp_logs");
        expect(history).toHaveLength(1);
        expect(logs).toHaveLength(1);
        for (const row of [...history, ...logs]) expect(row.tenant_id).toBe(TENANT);
    });

    it("updates only while the order is still contacted in this tenant", async () => {
        configure({ WEBHOOK_AUTH_MODE: "monitor" }, { api_key: "k" });
        await call();
        expect(state.updateFilters).toEqual(
            expect.arrayContaining([["tenant_id", TENANT], ["status", "contacted"]]),
        );
    });

    it("a reply after the order moved on writes no history or log", async () => {
        configure({ WEBHOOK_AUTH_MODE: "monitor" }, { api_key: "k" });
        state.stillContacted = false;
        const res = await call();
        expect(res.status).toBe(200);
        expect(await res.json()).toMatchObject({ message: "Order was already handled" });
        expect(state.inserts.filter(i => i.table !== "security_logs")).toHaveLength(0);
    });

    it("enforce: the legacy x-interakt-secret header is accepted", async () => {
        configure({ WEBHOOK_AUTH_MODE: "enforce" }, { webhook_secret: SECRET });
        const res = await call({ headers: { "x-interakt-secret": SECRET } });
        expect(res.status).toBe(200);
    });
});

describe("POST /api/webhooks/interakt/[tenantId] — a reply that is not a button", () => {
    const TYPED = JSON.stringify({
        type: "message_received",
        data: {
            customer: { phone_number: "7700000000", country_code: "+964" },
            message: { id: "in-1", message: "اريد اغير العنوان" },
        },
    });
    const send = (body: string, headers: Record<string, string> = {}) =>
        POST(
            new NextRequest(`https://app.example.com/api/webhooks/interakt/${TENANT}`, { method: "POST", body, headers }),
            { params: Promise.resolve({ tenantId: TENANT }) },
        );
    const signed = (body: string) => ({ "Interakt-Signature": `sha256=${createHmac("sha256", SECRET).update(body).digest("hex")}` });
    const saved = () => state.inserts.filter(i => i.table === "whatsapp_logs");

    beforeEach(() => {
        state.updates = [];
        state.inserts = [];
        state.updateFilters = [];
        state.seen = [];
        vi.spyOn(console, "info").mockImplementation(() => {});
        vi.spyOn(console, "warn").mockImplementation(() => {});
        configure({ WEBHOOK_AUTH_MODE: "monitor" }, { webhook_secret: SECRET });
    });
    afterEach(() => vi.restoreAllMocks());

    it("is saved on the customer's order, and the order is left alone", async () => {
        const res = await send(TYPED, signed(TYPED));
        expect(res.status).toBe(200);
        expect(saved()).toEqual([
            expect.objectContaining({
                tenant_id: TENANT,
                order_uuid: "order-uuid",
                direction: "inbound",
                status: "text",
                interakt_message_id: "in-1",
                payload: expect.objectContaining({ reply_text: "اريد اغير العنوان" }),
            }),
        ]);
        expect(state.updates).toHaveLength(0);
    });

    it("is not saved twice when Interakt sends it again", async () => {
        state.seen = [{ id: "row-1" }];
        await send(TYPED, signed(TYPED));
        expect(saved()).toHaveLength(0);
    });

    it("is not saved from an unsigned request", async () => {
        const res = await send(TYPED);
        expect(res.status).toBe(200);
        expect(saved()).toHaveLength(0);
    });
});

describe("POST /api/webhooks/interakt/[tenantId] — «تأكيد بالخصم» (audit OR-1)", () => {
    afterEach(() => {
        state.seen = [];
        state.orderRow = { id: "order-uuid", order_id: "#1001" };
        vi.restoreAllMocks();
    });

    it("confirms at the price the offer quoted", async () => {
        for (const method of ["info", "warn", "error"] as const) vi.spyOn(console, method).mockImplementation(() => {});
        configure({ WEBHOOK_AUTH_MODE: "monitor" }, { api_key: "k" });
        state.updates = [];
        state.updateFilters = [];
        state.stillContacted = true;
        state.orderRow = { id: "order-uuid", status: "contacted", version: 2, price: 40000, discount_amount: 0, delivery_fee: 5000, payment_status: "cod" };
        state.seen = [{ interakt_message_id: "m1", payload: { offer: { order_price: 40000, order_discount: 0, delivery_fee: 5000, offered_price: 36000 } } }];
        const res = await POST(
            new NextRequest(`https://app.example.com/api/webhooks/interakt/${TENANT}`, {
                method: "POST",
                body: BODY.replace("تأكيد ✅", "تأكيد بالخصم"),
            }),
            { params: Promise.resolve({ tenantId: TENANT }) },
        );
        expect(await res.json()).toMatchObject({ success: true, new_status: "confirmed" });
        expect(state.updates).toEqual([expect.objectContaining({ status: "confirmed", price: 36000, discount_amount: 4000 })]);
        expect(state.updateFilters).toEqual(expect.arrayContaining([["tenant_id", TENANT], ["version", 2]]));
    });
});
