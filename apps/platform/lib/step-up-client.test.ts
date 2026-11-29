import { afterEach, describe, expect, it, vi } from "vitest";
import { loadStepUpMethods, proveWithPassword, sendStepUpEmailLink } from "./step-up-client";

const fetchMock = vi.fn<typeof fetch>();

function reply(status: number, body: unknown): Response {
    return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

afterEach(() => {
    fetchMock.mockReset();
    vi.unstubAllGlobals();
});

function answer(response: Response) {
    fetchMock.mockResolvedValueOnce(response);
    vi.stubGlobal("fetch", fetchMock);
}

describe("loadStepUpMethods", () => {
    it("reads what the account can prove itself with", async () => {
        answer(reply(200, { success: true, data: { password: false, passkey: true, email: "owner@shop.iq" } }));
        expect(await loadStepUpMethods()).toEqual({ password: false, passkey: true, email: "owner@shop.iq" });
    });

    it("throws when the server cannot say, so the dialog offers a retry", async () => {
        answer(reply(500, { success: false }));
        await expect(loadStepUpMethods()).rejects.toThrow("step-up methods unavailable (500)");
    });
});

describe("proveWithPassword", () => {
    it("hands back the step-up token for the right password", async () => {
        answer(reply(200, { success: true, data: { step_up_token: "tok", expires_in: 300 } }));
        expect(await proveWithPassword("Layla2024!")).toEqual({ ok: true, token: "tok" });
        const [path, init] = fetchMock.mock.calls[0] ?? [];
        expect(path).toBe("/api/auth/step-up");
        expect(init?.body).toBe(JSON.stringify({ password: "Layla2024!" }));
    });

    it("says wrong only when the server says the password is wrong", async () => {
        answer(reply(401, { success: false, error: "wrong_password" }));
        expect(await proveWithPassword("x")).toEqual({ ok: false, reason: "wrong" });
        // Signed out meanwhile: a 401 that is not about the password.
        answer(reply(401, { success: false, error: "unauthorized" }));
        expect(await proveWithPassword("x")).toEqual({ ok: false, reason: "failed" });
        answer(reply(429, { success: false, error: "too_many" }));
        expect(await proveWithPassword("x")).toEqual({ ok: false, reason: "too_many" });
    });
});

describe("sendStepUpEmailLink", () => {
    it("tells sent, too many and failed apart", async () => {
        answer(reply(200, { success: true, data: { email: "owner@shop.iq" } }));
        expect(await sendStepUpEmailLink()).toEqual({ ok: true });
        answer(reply(429, { success: false, error: "too_many" }));
        expect(await sendStepUpEmailLink()).toEqual({ ok: false, reason: "too_many" });
        answer(reply(500, { success: false }));
        expect(await sendStepUpEmailLink()).toEqual({ ok: false, reason: "failed" });
    });
});
