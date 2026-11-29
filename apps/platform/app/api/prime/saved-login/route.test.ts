import { randomBytes } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { fakeServiceClient, type FakeCall, type FakeResult } from "@/lib/testing/fake-service-client";
import type { RequestCaller } from "@/lib/auth/require-request-caller";
import { sealPrimePassword } from "@/lib/prime/login-seal";

const TENANT = "11111111-1111-4111-8111-111111111111";
const KEY = randomBytes(32);

const state = vi.hoisted(() => ({
    caller: null as RequestCaller | null,
    row: null as Record<string, unknown> | null,
    /** The store's latest new-account request: who asked, for which login. */
    asked: null as Record<string, unknown> | null,
    owner: "owner-1",
    limit: { allowed: true, remaining: 9, reset: 0 } as { allowed: boolean; remaining: number; reset: number; error?: string },
    reads: [] as FakeCall[],
    reported: vi.fn(),
}));

function respond(call: FakeCall): FakeResult {
    state.reads.push(call);
    if (call.table === "prime_saved_logins") return { data: state.row };
    if (call.table === "prime_link_requests") return { data: state.asked };
    return {};
}

vi.mock("@/lib/auth/require-request-caller", () => ({ requireRequestCaller: async () => state.caller }));
vi.mock("@/lib/supabase-server", () => ({
    createSupabaseServiceClient: () =>
        fakeServiceClient(respond, {
            rpc: (name) => (name === "support_shop_owner" ? { data: [{ user_id: state.owner, name: "Sara" }] } : {}),
        }).client,
}));
vi.mock("@/lib/rate-limit", () => ({ consumeRateLimit: async () => state.limit, rateLimitHeaders: () => ({}) }));
vi.mock("@/lib/order-telemetry", () => ({ reportOrderError: (...args: unknown[]) => state.reported(...args) }));
vi.mock("@/lib/prime/login-seal", async (importOriginal) => ({
    ...(await importOriginal<typeof import("@/lib/prime/login-seal")>()),
    primeLoginKeyFromEnv: () => KEY,
}));

import { GET } from "./route";

const get = (reveal = false) =>
    GET(new NextRequest(`http://localhost/api/prime/saved-login${reveal ? "?reveal=1" : ""}`, { headers: { Authorization: "Bearer t" } }));

const admin = (userId: string): RequestCaller => ({ ok: true, userId, tenantId: TENANT, role: "admin", platformAdmin: false, readOnly: false });

beforeEach(() => {
    state.caller = admin("owner-1");
    state.row = { login_id: "sara_shop", password_sealed: sealPrimePassword("pass-1234", TENANT, KEY) };
    state.asked = { requested_by: "manager-2", new_login_id: "sara_shop" };
    state.owner = "owner-1";
    state.limit = { allowed: true, remaining: 9, reset: 0 };
    state.reads = [];
    state.reported = vi.fn();
});

describe("GET /api/prime/saved-login", () => {
    it("shows the login, and the password only when asked", async () => {
        expect(await (await get()).json()).toEqual({ success: true, saved: { loginId: "sara_shop" }, canReveal: true });
        const res = await get(true);
        expect(res.headers.get("cache-control")).toBe("no-store");
        expect(await res.json()).toEqual({ success: true, saved: { loginId: "sara_shop", password: "pass-1234" } });
    });

    it("never opens the password for our staff or a look-only support view", async () => {
        state.caller = { ok: true, userId: "staff", tenantId: TENANT, role: "super_admin", platformAdmin: true, readOnly: false };
        expect((await get(true)).status).toBe(403);
        state.caller = { ok: true, userId: "staff", tenantId: TENANT, role: "admin", platformAdmin: true, readOnly: true };
        expect((await get(true)).status).toBe(403);
    });

    it("the admin who asked for the account opens the password", async () => {
        state.caller = admin("manager-2");
        expect(await (await get(true)).json()).toEqual({ success: true, saved: { loginId: "sara_shop", password: "pass-1234" } });
        const asked = state.reads.find((c) => c.table === "prime_link_requests");
        expect(asked?.filters).toEqual(
            expect.arrayContaining([
                { method: "eq", args: ["tenant_id", TENANT] },
                { method: "eq", args: ["kind", "new"] },
            ]),
        );
    });

    it("another admin of the store sees the login only (C-04)", async () => {
        state.caller = admin("cashier-admin-3");
        expect(await (await get()).json()).toEqual({ success: true, saved: { loginId: "sara_shop" }, canReveal: false });
        const res = await get(true);
        expect(res.status).toBe(403);
        expect(JSON.stringify(await res.json())).not.toContain("pass-1234");
    });

    it("asking for another login than the saved one gives no right to it", async () => {
        state.caller = admin("manager-2");
        state.asked = { requested_by: "manager-2", new_login_id: "older_login" };
        expect((await get(true)).status).toBe(403);
    });

    it("refuses when the limiter cannot count, and reports it", async () => {
        state.limit = { allowed: true, remaining: 0, reset: 0, error: "redis down" };
        const res = await get(true);
        expect(res.status).toBe(503);
        expect(JSON.stringify(await res.json())).not.toContain("pass-1234");
        expect(state.reported).toHaveBeenCalled();
    });

    it("refuses after too many looks in a minute, and the refusal is not cached either", async () => {
        state.limit = { allowed: false, remaining: 0, reset: 0 };
        const res = await get(true);
        expect(res.status).toBe(429);
        expect(res.headers.get("cache-control")).toBe("no-store");
    });

    it("a store with no saved sign-in gets none", async () => {
        state.row = null;
        expect(await (await get(true)).json()).toEqual({ success: true, saved: null });
    });
});
