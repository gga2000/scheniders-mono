import { beforeEach, describe, expect, it, vi } from "vitest";
import { fakeServiceClient, type FakeCall } from "@/lib/testing/fake-service-client";
import { fakeSessionClient, TEST_SESSION_ID, TEST_USER, TEST_USER_ID } from "@/lib/testing/signed-in-session";

const consumeRateLimit = vi.fn();
const checkAccountPassword = vi.fn();

let session = fakeSessionClient();
let fake = fakeServiceClient(() => ({ count: 1 }), { rpc: () => ({ data: true }) });

vi.mock("@/lib/supabase-server", () => ({
    createSupabaseServerClient: async () => session.client,
    createSupabaseServiceClient: () => fake.client,
}));
vi.mock("@/lib/rate-limit", () => ({
    consumeRateLimit: (...args: unknown[]) => consumeRateLimit(...args),
    rateLimitHeaders: () => ({ "Retry-After": "60" }),
}));
// The sign-in it makes is checkAccountPassword's own test (lib/auth/step-up.test.ts).
vi.mock("@/lib/auth/step-up", async (importOriginal) => ({
    ...(await importOriginal<typeof import("@/lib/auth/step-up")>()),
    checkAccountPassword: (...args: unknown[]) => checkAccountPassword(...args),
}));

import { NextRequest } from "next/server";
import { GET, POST } from "./route";

function post(body: unknown, headers: Record<string, string> = { origin: "https://app.test", "sec-fetch-site": "same-origin" }) {
    return new NextRequest("https://app.test/api/auth/step-up", {
        method: "POST",
        headers: { "content-type": "application/json", ...headers },
        body: JSON.stringify(body),
    });
}

const get = () => GET(new NextRequest("https://app.test/api/auth/step-up"));
const proofsIssued = () => fake.calls.filter((call: FakeCall) => call.table === "auth_step_up_proofs" && call.op === "insert");

beforeEach(() => {
    vi.clearAllMocks();
    session = fakeSessionClient();
    fake = fakeServiceClient(() => ({ count: 1 }), { rpc: () => ({ data: true }) });
    consumeRateLimit.mockResolvedValue({ allowed: true, remaining: 4, resetAt: null, retryAfterSeconds: 0 });
    checkAccountPassword.mockResolvedValue("ok");
});

describe("GET /api/auth/step-up", () => {
    it("says how the signed-in account can prove it is them", async () => {
        const res = await get();
        expect(res.status).toBe(200);
        expect(await res.json()).toEqual({ success: true, data: { password: true, passkey: true, email: "owner@shop.iq" } });
    });

    it("needs a signed-in account that is not a look-only support view", async () => {
        session = fakeSessionClient({ user: null });
        expect((await get()).status).toBe(401);
        session = fakeSessionClient({ user: { ...TEST_USER, app_metadata: { support_viewer: true } } });
        expect((await get()).status).toBe(403);
    });
});

describe("POST /api/auth/step-up", () => {
    it("checks the current password and hands this session a proof for 5 minutes", async () => {
        const res = await POST(post({ password: "Layla2024!" }));
        expect(res.status).toBe(200);
        const body = await res.json();
        expect(body).toMatchObject({ success: true, data: { expires_in: 300 } });
        expect(body.data.step_up_token).toMatch(/^[A-Za-z0-9_-]{43}$/);
        expect(checkAccountPassword).toHaveBeenCalledWith(TEST_USER, "Layla2024!");
        expect(proofsIssued()).toEqual([expect.objectContaining({ payload: expect.objectContaining({ user_id: TEST_USER_ID, session_id: TEST_SESSION_ID, method: "password" }) })]);
        expect(res.headers.get("cache-control")).toBe("no-store");
    });

    it("says a wrong password is wrong, and hands out nothing", async () => {
        checkAccountPassword.mockResolvedValue("wrong");
        const res = await POST(post({ password: "guess" }));
        expect(res.status).toBe(401);
        expect(await res.json()).toEqual({ success: false, error: "wrong_password" });
        expect(proofsIssued()).toEqual([]);
    });

    it("gives a stolen session 5 guesses in 15 minutes, and none at all while the limiter is down", async () => {
        await POST(post({ password: "guess" }));
        expect(consumeRateLimit).toHaveBeenCalledWith(`step-up-password:${TEST_USER_ID}`, 5, 15 * 60);

        consumeRateLimit.mockResolvedValue({ allowed: false, remaining: 0, resetAt: null, retryAfterSeconds: 600 });
        expect((await POST(post({ password: "guess" }))).status).toBe(429);

        checkAccountPassword.mockClear();
        consumeRateLimit.mockResolvedValue({ allowed: true, remaining: 5, resetAt: null, retryAfterSeconds: 0, error: "redis down" });
        await expect(POST(post({ password: "guess" }))).rejects.toThrow("Rate limiter unavailable");
        expect(checkAccountPassword).not.toHaveBeenCalled();
    });

    it("passes on the auth server's own limit", async () => {
        checkAccountPassword.mockResolvedValue("too_many");
        expect((await POST(post({ password: "guess" }))).status).toBe(429);
        expect(proofsIssued()).toEqual([]);
    });

    it("refuses a store page's cross-site write, a missing password, no session and a support view", async () => {
        const crossSite = await POST(post({ password: "x" }, { origin: "https://shop1.app.test", "sec-fetch-site": "same-site" }));
        expect(crossSite.status).toBe(403);
        expect(await crossSite.json()).toMatchObject({ code: "cross_site" });
        expect((await POST(post({}))).status).toBe(422);
        session = fakeSessionClient({ user: null });
        expect((await POST(post({ password: "x" }))).status).toBe(401);
        session = fakeSessionClient({ user: { ...TEST_USER, app_metadata: { support_viewer: true } } });
        expect((await POST(post({ password: "x" }))).status).toBe(403);
        expect(checkAccountPassword).not.toHaveBeenCalled();
    });
});
