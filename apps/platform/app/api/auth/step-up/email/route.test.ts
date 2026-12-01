import { beforeEach, describe, expect, it, vi } from "vitest";
import { fakeSessionClient, TEST_USER, TEST_USER_ID } from "@/lib/testing/signed-in-session";

const consumeRateLimit = vi.fn();
const resetPasswordForEmail = vi.fn();
const reportOrderError = vi.fn();
let session = fakeSessionClient();

vi.mock("@/lib/supabase-server", () => ({
    createSupabaseServerClient: async () => session.client,
    createSupabaseServiceClient: () => ({ auth: { resetPasswordForEmail } }),
}));
vi.mock("@/lib/rate-limit", () => ({
    consumeRateLimit: (...args: unknown[]) => consumeRateLimit(...args),
    rateLimitHeaders: () => ({ "Retry-After": "60" }),
}));
vi.mock("@/lib/order-telemetry", () => ({ reportOrderError: (...args: unknown[]) => reportOrderError(...args) }));

import { AuthApiError } from "@supabase/supabase-js";
import { NextRequest } from "next/server";
import { POST } from "./route";

function post(headers: Record<string, string> = { origin: "https://app.test", "sec-fetch-site": "same-origin" }) {
    return POST(new NextRequest("https://app.test/api/auth/step-up/email", { method: "POST", headers }));
}

beforeEach(() => {
    vi.clearAllMocks();
    session = fakeSessionClient();
    consumeRateLimit.mockResolvedValue({ allowed: true, remaining: 2, resetAt: null, retryAfterSeconds: 0 });
    resetPasswordForEmail.mockResolvedValue({ data: {}, error: null });
});

describe("POST /api/auth/step-up/email", () => {
    it("sends the password-reset link to the account's own address, opening the new-password page", async () => {
        const res = await post();
        expect(res.status).toBe(200);
        expect(await res.json()).toEqual({ success: true, data: { email: "owner@shop.iq" } });
        expect(resetPasswordForEmail).toHaveBeenCalledWith("owner@shop.iq", { redirectTo: "https://app.test/reset-password" });
        expect(consumeRateLimit).toHaveBeenCalledWith(`step-up-email:${TEST_USER_ID}`, 3, 3600);
    });

    it("sends nothing over the limit, or when Supabase's own limit says no", async () => {
        consumeRateLimit.mockResolvedValueOnce({ allowed: false, remaining: 0, resetAt: null, retryAfterSeconds: 60 });
        expect((await post()).status).toBe(429);
        expect(resetPasswordForEmail).not.toHaveBeenCalled();

        resetPasswordForEmail.mockResolvedValueOnce({ data: null, error: new AuthApiError("rate limited", 429, "over_email_send_rate_limit") });
        expect((await post()).status).toBe(429);

        resetPasswordForEmail.mockResolvedValueOnce({ data: null, error: new AuthApiError("smtp", 500, "unexpected_failure") });
        await expect(post()).rejects.toThrow("step-up email not sent");
    });

    it("refuses a cross-site write, no session, a support view and an account with no email", async () => {
        expect((await post({ origin: "https://shop1.app.test", "sec-fetch-site": "same-site" })).status).toBe(403);
        session = fakeSessionClient({ user: null });
        expect((await post()).status).toBe(401);
        session = fakeSessionClient({ user: { ...TEST_USER, app_metadata: { support_viewer: true } } });
        expect((await post()).status).toBe(403);
        session = fakeSessionClient({ user: { id: TEST_USER_ID, app_metadata: {} } });
        expect((await post()).status).toBe(409);
        expect(resetPasswordForEmail).not.toHaveBeenCalled();
    });
});
