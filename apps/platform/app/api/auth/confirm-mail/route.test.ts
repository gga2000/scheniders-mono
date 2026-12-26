import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { fakeServiceClient } from "@/lib/testing/fake-service-client";
import { fakeSessionClient, TEST_USER_ID, type SessionOptions } from "@/lib/testing/signed-in-session";

const consumeRateLimit = vi.fn();
const mailConfirmLinkAgain = vi.fn();
const changeUnprovenEmail = vi.fn();
const emailInUse = vi.fn();
const reportOrderError = vi.fn();
let session: SessionOptions;
/** The live step-up proofs of this session; spending one answers its id. */
let proofs: { id: string }[];
let service: ReturnType<typeof fakeServiceClient>;

vi.mock("@/lib/supabase-server", () => ({
    createSupabaseServerClient: async () => fakeSessionClient(session).client,
    createSupabaseServiceClient: () => service.client,
}));
vi.mock("@/lib/rate-limit", () => ({
    consumeRateLimit: (...args: unknown[]) => consumeRateLimit(...args),
    rateLimitHeaders: () => ({ "Retry-After": "60" }),
}));
vi.mock("@/lib/order-telemetry", () => ({ reportOrderError: (...args: unknown[]) => reportOrderError(...args) }));
vi.mock("@/lib/auth/unproven-email", () => ({
    mailConfirmLinkAgain: (...args: unknown[]) => mailConfirmLinkAgain(...args),
    changeUnprovenEmail: (...args: unknown[]) => changeUnprovenEmail(...args),
}));
vi.mock("@/lib/signup-fix", () => ({ emailInUse: (...args: unknown[]) => emailInUse(...args) }));

import { POST } from "./route";

const RETURN = "https://app.test/api/auth/callback?next=/orders";
const unproven = { id: TEST_USER_ID, email: "Shop@gmial.com", app_metadata: { email_unproven: true } };

function request(body: Record<string, unknown> = {}, headers: Record<string, string> = { origin: "https://app.test" }) {
    return new NextRequest("https://app.test/api/auth/confirm-mail", {
        method: "POST",
        headers: { "content-type": "application/json", host: "app.test", ...headers },
        body: JSON.stringify(body),
    });
}

const answer = async (body?: Record<string, unknown>) => {
    const res = await POST(request(body));
    return { status: res.status, body: await res.json() };
};

describe("POST /api/auth/confirm-mail", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        session = { user: unproven, passwordSignedInAt: Date.now() - 60_000 };
        consumeRateLimit.mockResolvedValue({ allowed: true, remaining: 5, resetAt: null, retryAfterSeconds: 0 });
        mailConfirmLinkAgain.mockResolvedValue({ sent: true });
        changeUnprovenEmail.mockResolvedValue({ ok: true });
        emailInUse.mockResolvedValue(false);
        proofs = [];
        service = fakeServiceClient(() => ({ data: proofs }));
    });

    it("mails the link again to the account's own address", async () => {
        expect(await answer()).toEqual({ status: 200, body: { success: true, data: { email: "shop@gmial.com" } } });
        expect(mailConfirmLinkAgain).toHaveBeenCalledWith(expect.anything(), { userId: TEST_USER_ID, email: "shop@gmial.com" }, RETURN);
        expect(changeUnprovenEmail).not.toHaveBeenCalled();
    });

    it("moves the account to the fixed address, which gets the link", async () => {
        expect(await answer({ email: " Shop@Gmail.com " })).toEqual({ status: 200, body: { success: true, data: { email: "shop@gmail.com" } } });
        expect(changeUnprovenEmail).toHaveBeenCalledWith(
            expect.anything(),
            { userId: TEST_USER_ID, from: "shop@gmial.com", to: "shop@gmail.com" },
            RETURN,
        );
    });

    it("asks who it is before moving the address, unless the password was typed moments ago", async () => {
        session.passwordSignedInAt = Date.now() - 60 * 60_000;
        expect(await answer({ email: "shop@gmail.com" })).toEqual({ status: 403, body: { success: false, code: "step_up_required" } });
        expect(changeUnprovenEmail).not.toHaveBeenCalled();
        expect(emailInUse).not.toHaveBeenCalled();
        // Sending to the same address again needs none.
        expect((await answer()).status).toBe(200);
    });

    it("spends the proof on the move, and gives it back when the address does not move", async () => {
        session.passwordSignedInAt = undefined;
        proofs = [{ id: "a0000000-0000-4000-8000-00000000000a" }];
        const fix = { email: "shop@gmail.com", step_up_token: "proof" };
        const proofWrites = () => service.calls.map((call) => call.payload);
        expect((await answer(fix)).status).toBe(200);
        expect(proofWrites()).toEqual([{ used_at: expect.any(String) }]);
        emailInUse.mockResolvedValue(true);
        expect((await answer(fix)).status).toBe(409);
        expect(proofWrites().slice(1)).toEqual([{ used_at: expect.any(String) }, { used_at: null }]);
    });

    it("says when the address belongs to another account, and moves nothing", async () => {
        emailInUse.mockResolvedValue(true);
        expect(await answer({ email: "taken@gmail.com" })).toEqual({ status: 409, body: { success: false, code: "email_taken" } });
        expect(changeUnprovenEmail).not.toHaveBeenCalled();
    });

    it.each([
        ["again", {}],
        ["to a fixed address", { email: "shop@gmail.com" }],
    ])("passes on the auth server's pause between two mails (%s)", async (_name, body) => {
        mailConfirmLinkAgain.mockResolvedValue({ sent: false, waitSeconds: 40 });
        changeUnprovenEmail.mockResolvedValue({ ok: false, waitSeconds: 40 });
        expect(await answer(body)).toEqual({ status: 429, body: { success: false, code: "wait", retry_after: 40 } });
    });

    it.each([
        ["again", {}],
        ["to a fixed address", { email: "shop@gmail.com" }],
    ])("says the email is confirmed when the link was pressed meanwhile (%s)", async (_name, body) => {
        mailConfirmLinkAgain.mockResolvedValue({ sent: false, proven: true });
        changeUnprovenEmail.mockResolvedValue({ ok: false, confirmed: true });
        expect(await answer(body)).toEqual({ status: 409, body: { success: false, code: "confirmed" } });
    });

    it("changes nothing on an account whose email is confirmed", async () => {
        session.user = { ...unproven, app_metadata: {} };
        expect(await answer({ email: "other@gmail.com" })).toEqual({ status: 409, body: { success: false, code: "confirmed" } });
        expect(changeUnprovenEmail).not.toHaveBeenCalled();
        expect(mailConfirmLinkAgain).not.toHaveBeenCalled();
    });

    it("reports a mail that did not go out, and says so", async () => {
        mailConfirmLinkAgain.mockResolvedValue({ sent: false, error: new Error("smtp down") });
        expect(await answer()).toEqual({ status: 502, body: { success: false, code: "send_failed" } });
        expect(reportOrderError).toHaveBeenCalled();
    });

    it("stops after too many mails in an hour", async () => {
        consumeRateLimit.mockResolvedValue({ allowed: false, remaining: 0, resetAt: null, retryAfterSeconds: 60 });
        expect(await answer()).toEqual({ status: 429, body: { success: false, code: "too_many" } });
        expect((await answer({ email: "shop@gmail.com" })).status).toBe(429);
        expect(mailConfirmLinkAgain).not.toHaveBeenCalled();
        expect(changeUnprovenEmail).not.toHaveBeenCalled();
    });

    it("refuses a page elsewhere, no session, a look-only support view and an address that is not one", async () => {
        expect((await POST(request({}, { origin: "https://shop.app.test" }))).status).toBe(403);
        expect((await answer({ email: "shop@" })).status).toBe(422);
        session.user = { ...unproven, app_metadata: { email_unproven: true, support_viewer: true } };
        expect((await answer()).status).toBe(403);
        session.user = null;
        expect((await answer()).status).toBe(401);
        expect(mailConfirmLinkAgain).not.toHaveBeenCalled();
    });
});
