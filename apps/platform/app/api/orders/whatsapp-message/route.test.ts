import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest, NextResponse } from "next/server";

const state = vi.hoisted(() => ({
    caller: { ok: true, userId: "u1", tenantId: "t1", role: "employee", platformAdmin: false, readOnly: false } as Record<string, unknown>,
    order: null as Record<string, unknown> | null,
    orderFilters: [] as Array<[string, unknown]>,
    store: { name: "Scheniders", whatsapp: "07700000000" } as Record<string, unknown> | null,
    custom: null as { name: string; body: string; category: string } | null,
}));

vi.mock("@/lib/auth/require-request-caller", () => ({
    requireRequestCaller: vi.fn(async () => state.caller),
}));
vi.mock("@/lib/supabase-server", () => ({
    createSupabaseServerClientWithToken: () => ({
        from: (table: string) => {
            const chain = {
                select: () => chain,
                eq: (col: string, val: unknown) => {
                    if (table === "orders") state.orderFilters.push([col, val]);
                    return chain;
                },
                maybeSingle: async () => ({ data: table === "orders" ? state.order : null, error: null }),
            };
            return chain;
        },
    }),
}));
vi.mock("@/lib/interakt", async (importOriginal) => {
    const actual = await importOriginal<typeof import("@/lib/interakt")>();
    return {
        ...actual,
        loadStoreContact: vi.fn(async () => state.store),
        loadCustomTemplate: vi.fn(async () => state.custom),
    };
});

import { GET } from "./route";
import { FERMI_ORDER_TEMPLATE_BODIES } from "@scheniders/shared/whatsapp-custom-templates";

const ORDER_ID = "11111111-1111-4111-8111-111111111111";

function req(params: Record<string, string>): NextRequest {
    const url = new URL("http://x/api/orders/whatsapp-message");
    for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
    return new NextRequest(url, { headers: { Authorization: "Bearer tok" } });
}

beforeEach(() => {
    state.caller = { ok: true, userId: "u1", tenantId: "t1", role: "employee", platformAdmin: false, readOnly: false };
    state.order = {
        id: ORDER_ID,
        order_id: "4261207016",
        tenant_id: "t1",
        customer_name: "Bilal\nAli",
        phone: "07732834066",
        secondary_phone: "07701452290",
        governorate: "Baghdad",
        price: 92500,
        items: [{ name: "Fusion", quantity: 1, price: 92500 }],
        status: "new",
    };
    state.orderFilters = [];
    state.store = { name: "Scheniders", whatsapp: "07700000000" };
    state.custom = null;
});

describe("GET /api/orders/whatsapp-message", () => {
    it("answers with the caller's refusal when they are not signed in", async () => {
        state.caller = { ok: false, response: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) };
        const res = await GET(req({ orderId: ORDER_ID, type: "confirmation" }));
        expect(res.status).toBe(401);
    });

    it("reads the order only in the caller's own shop and gives Fermi's wording with the values the send puts in", async () => {
        const res = await GET(req({ orderId: ORDER_ID, type: "confirmation" }));
        expect(res.status).toBe(200);
        expect(state.orderFilters).toContainEqual(["tenant_id", "t1"]);
        const body = await res.json();
        expect(body.body).toBe(FERMI_ORDER_TEMPLATE_BODIES.confirmation);
        expect(body.custom).toBe(false);
        expect(body.values.order_number).toBe("4261207016");
        expect(body.values.store_name).toBe("Scheniders");
        // Same cleaning as the send: no line breaks inside a value.
        expect(body.values.customer_name).not.toMatch(/\n/);
    });

    it("gives the shop's own live wording when it has one", async () => {
        state.custom = { name: "shop_confirm", body: "هلا {{customer_name}}", category: "UTILITY" };
        const body = await (await GET(req({ orderId: ORDER_ID, type: "confirmation" }))).json();
        expect(body.body).toBe("هلا {{customer_name}}");
        expect(body.custom).toBe(true);
    });

    it("puts the second number in when it is picked, and refuses it on an order without one", async () => {
        const first = await (await GET(req({ orderId: ORDER_ID, type: "reminder", number: "first" }))).json();
        const second = await (await GET(req({ orderId: ORDER_ID, type: "reminder", number: "second" }))).json();
        expect(second.values.phone).not.toBe(first.values.phone);

        state.order = { ...state.order, secondary_phone: null };
        const res = await GET(req({ orderId: ORDER_ID, type: "reminder", number: "second" }));
        expect(res.status).toBe(400);
    });

    it("says so when the store has no WhatsApp number", async () => {
        state.store = null;
        const res = await GET(req({ orderId: ORDER_ID, type: "discount" }));
        expect(res.status).toBe(409);
        expect((await res.json()).error).toBe("store_contact_missing");
    });

    it("404s an order it cannot read", async () => {
        state.order = null;
        const res = await GET(req({ orderId: ORDER_ID, type: "confirmation" }));
        expect(res.status).toBe(404);
    });

    it("refuses a bad type", async () => {
        const res = await GET(req({ orderId: ORDER_ID, type: "hello" }));
        expect(res.status).toBe(400);
    });
});
