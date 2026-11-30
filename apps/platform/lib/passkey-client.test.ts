import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const startRegistration = vi.fn();
const startAuthentication = vi.fn();
vi.mock("@simplewebauthn/browser", async (importOriginal) => ({
    ...(await importOriginal<typeof import("@simplewebauthn/browser")>()),
    startRegistration: (...args: unknown[]) => startRegistration(...args),
    startAuthentication: (...args: unknown[]) => startAuthentication(...args),
}));

import { proveWithPasskey, registerPasskey } from "./passkey-client";

const CHALLENGE_ID = "66666666-6666-4666-8666-666666666666";
const fetchMock = vi.fn<typeof fetch>();

function reply(status: number, body: unknown): Response {
    return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}
const options = () => reply(200, { success: true, data: { challenge_id: CHALLENGE_ID, options: { challenge: "c" } } });
const stepUpRequired = () => reply(403, { success: false, error: "step_up_required" });
const sentBody = (call: number): unknown => JSON.parse(String(fetchMock.mock.calls[call]?.[1]?.body));

beforeEach(() => {
    vi.stubGlobal("fetch", fetchMock);
    startRegistration.mockResolvedValue({ id: "cred" });
    startAuthentication.mockResolvedValue({ id: "cred" });
});

afterEach(() => {
    vi.clearAllMocks();
    fetchMock.mockReset();
    vi.unstubAllGlobals();
});

describe("registerPasskey", () => {
    it("sends the step-up proof to both steps", async () => {
        fetchMock.mockResolvedValueOnce(options()).mockResolvedValueOnce(reply(200, { success: true }));
        expect(await registerPasskey("tok")).toEqual({ ok: true });
        expect(sentBody(0)).toEqual({ step_up_token: "tok" });
        expect(sentBody(1)).toMatchObject({ challenge_id: CHALLENGE_ID, step_up_token: "tok" });
    });

    it("sends no proof right after a password sign-in", async () => {
        fetchMock.mockResolvedValueOnce(options()).mockResolvedValueOnce(reply(200, { success: true }));
        expect(await registerPasskey()).toEqual({ ok: true });
        expect(sentBody(0)).toEqual({});
        expect(sentBody(1)).not.toHaveProperty("step_up_token");
    });

    it("says the account must prove itself first, before any device prompt", async () => {
        fetchMock.mockResolvedValueOnce(stepUpRequired());
        expect(await registerPasskey()).toEqual({ ok: false, reason: "step_up" });
        expect(startRegistration).not.toHaveBeenCalled();
    });

    it("says so too when the proof ran out by the time the passkey was made", async () => {
        fetchMock.mockResolvedValueOnce(options()).mockResolvedValueOnce(stepUpRequired());
        expect(await registerPasskey("tok")).toEqual({ ok: false, reason: "step_up" });
    });

    it("keeps any other refusal a plain failure", async () => {
        fetchMock.mockResolvedValueOnce(reply(403, { success: false, error: "support_view" }));
        expect(await registerPasskey()).toEqual({ ok: false, reason: "failed" });
    });
});

describe("proveWithPasskey", () => {
    it("signs this user's challenge and hands back the step-up token", async () => {
        fetchMock.mockResolvedValueOnce(options()).mockResolvedValueOnce(reply(200, { success: true, data: { step_up_token: "tok" } }));
        expect(await proveWithPasskey()).toEqual({ ok: true, token: "tok" });
        expect(fetchMock.mock.calls.map(([path]) => path)).toEqual(["/api/auth/step-up/passkey/options", "/api/auth/step-up/passkey/verify"]);
        expect(sentBody(1)).toEqual({ challenge_id: CHALLENGE_ID, response: { id: "cred" } });
    });

    it("says nothing when the owner closes the prompt, and tells too many and failed apart", async () => {
        fetchMock.mockResolvedValueOnce(options());
        startAuthentication.mockRejectedValueOnce(Object.assign(new Error("closed"), { name: "NotAllowedError" }));
        expect(await proveWithPasskey()).toEqual({ ok: false, reason: "cancelled" });

        fetchMock.mockResolvedValueOnce(reply(429, { success: false, error: "too_many" }));
        expect(await proveWithPasskey()).toEqual({ ok: false, reason: "too_many" });

        fetchMock.mockResolvedValueOnce(options()).mockResolvedValueOnce(reply(401, { success: false, error: "not_verified" }));
        expect(await proveWithPasskey()).toEqual({ ok: false, reason: "failed" });
    });
});
