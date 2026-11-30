import { createHash, randomBytes } from "node:crypto";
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
    /** Whether the step-up proof the request carries is live (lib/auth/step-up.ts spends it in one update). */
    proofHolds: true,
}));

const PROOF_ID = "33333333-3333-4333-8333-333333333333";
const SESSION_ID = "5b7c1d3e-9a2f-4c6b-8e1d-2f3a4b5c6d7e";

function respond(call: FakeCall): FakeResult {
    state.reads.push(call);
    if (call.table === "prime_saved_logins") return { data: state.row };
    if (call.table === "prime_link_requests") return { data: state.asked };
    if (call.table === "auth_step_up_proofs" && call.op === "update") {
        const releasing = (call.payload as { used_at: string | null }).used_at === null;
        return releasing || !state.proofHolds ? { data: [] } : { data: [{ id: PROOF_ID }] };
    }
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

/** The caller's bearer token: this session, signed in with the password at `passwordAt` (ms), or by a link or QR. */
function bearer(passwordAt?: number) {
    const userId = state.caller?.ok ? state.caller.userId : "nobody";
    const part = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
    const amr = passwordAt === undefined ? [{ method: "otp", timestamp: 1 }] : [{ method: "password", timestamp: Math.floor(passwordAt / 1000) }];
    return `${part({ alg: "HS256" })}.${part({ sub: userId, session_id: SESSION_ID, amr })}.sig`;
}

/** A reveal carries a step-up proof unless told otherwise. */
const get = (reveal = false, { stepUpToken = "tok" as string | null, passwordAt = undefined as number | undefined, query = "" } = {}) =>
    GET(
        new NextRequest(`http://localhost/api/prime/saved-login${reveal ? "?reveal=1" : ""}${query}`, {
            headers: { Authorization: `Bearer ${bearer(passwordAt)}`, ...(stepUpToken === null ? {} : { "X-Step-Up-Token": stepUpToken }) },
        }),
    );

const proofSpends = () => state.reads.filter((c) => c.table === "auth_step_up_proofs" && (c.payload as { used_at: string | null }).used_at !== null);

const admin = (userId: string): RequestCaller => ({ ok: true, userId, tenantId: TENANT, role: "admin", platformAdmin: false, readOnly: false });

beforeEach(() => {
    state.caller = admin("owner-1");
    state.row = { login_id: "sara_shop", password_sealed: sealPrimePassword("pass-1234", TENANT, KEY) };
    state.asked = { requested_by: "manager-2", new_login_id: "sara_shop" };
    state.owner = "owner-1";
    state.limit = { allowed: true, remaining: 9, reset: 0 };
    state.reads = [];
    state.reported = vi.fn();
    state.proofHolds = true;
});

describe("GET /api/prime/saved-login?reveal=1 needs a fresh proof (round 3, S-02)", () => {
    it("refuses to open the password without a step-up proof, and says so", async () => {
        const res = await get(true, { stepUpToken: null });
        expect(res.status).toBe(403);
        expect(res.headers.get("cache-control")).toBe("no-store");
        const body = await res.json();
        expect(body).toEqual({ success: false, error: "step_up_required" });
        expect(JSON.stringify(body)).not.toContain("pass-1234");
    });

    it("refuses a proof that is not this session's, spent or run out", async () => {
        state.proofHolds = false;
        const res = await get(true);
        expect(res.status).toBe(403);
        expect(JSON.stringify(await res.json())).not.toContain("pass-1234");
    });

    it("opens it with a proof, spent once for this user and this session", async () => {
        const res = await get(true);
        expect(await res.json()).toEqual({ success: true, saved: { loginId: "sara_shop", password: "pass-1234" } });
        const [spend] = proofSpends();
        expect(spend?.filters).toEqual(
            expect.arrayContaining([
                { method: "eq", args: ["token_hash", createHash("sha256").update("tok").digest("hex")] },
                { method: "eq", args: ["user_id", "owner-1"] },
                { method: "eq", args: ["session_id", SESSION_ID] },
            ]),
        );
    });

    it("lets a password sign-in of moments ago open it without a proof", async () => {
        const res = await get(true, { stepUpToken: null, passwordAt: Date.now() - 60_000 });
        expect(await res.json()).toEqual({ success: true, saved: { loginId: "sara_shop", password: "pass-1234" } });
        expect(proofSpends()).toEqual([]);
    });

    it("takes the proof from its header only, never from the URL", async () => {
        const res = await get(true, { stepUpToken: null, query: "&step_up_token=tok" });
        expect(res.status).toBe(403);
        expect(proofSpends()).toEqual([]);
    });

    it("spends no proof for an admin who may not open it, nor while the limiter cannot count", async () => {
        state.caller = admin("cashier-admin-3");
        expect((await get(true)).status).toBe(403);
        state.caller = admin("owner-1");
        state.limit = { allowed: true, remaining: 0, reset: 0, error: "redis down" };
        expect((await get(true)).status).toBe(503);
        expect(proofSpends()).toEqual([]);
    });

    it("asks for no proof just to show the login", async () => {
        expect(await (await get(false, { stepUpToken: null })).json()).toEqual({ success: true, saved: { loginId: "sara_shop" }, canReveal: true });
        expect(state.reads.some((c) => c.table === "auth_step_up_proofs")).toBe(false);
    });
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
