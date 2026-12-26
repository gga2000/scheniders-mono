import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const getUser = vi.fn();
const refreshSession = vi.fn();
vi.mock("@/lib/supabase", () => ({ supabase: { auth: { getUser: () => getUser(), refreshSession: () => refreshSession() } } }));

import { askForConfirmMail, takeEmailProof } from "./confirm-mail-client";

const fetchMock = vi.fn<(input: string, init?: RequestInit) => Promise<Response>>();
const answers = (status: number, body: unknown) => fetchMock.mockResolvedValueOnce(new Response(JSON.stringify(body), { status }));
const sent = () => JSON.parse(String(fetchMock.mock.lastCall?.[1]?.body)) as unknown;

beforeEach(() => vi.stubGlobal("fetch", fetchMock));
afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetAllMocks();
});

describe("asking for the confirm mail", () => {
    it("asks for the account's own address, or moves it to the right one first", async () => {
        answers(200, { success: true, data: { email: "noon@example.com" } });
        expect(await askForConfirmMail()).toEqual({ ok: true, email: "noon@example.com" });
        expect(fetchMock.mock.lastCall?.[0]).toBe("/api/auth/confirm-mail");
        expect(sent()).toEqual({});

        answers(200, { success: true, data: { email: "right@example.com" } });
        expect(await askForConfirmMail({ email: "right@example.com", stepUpToken: "tok" })).toEqual({ ok: true, email: "right@example.com" });
        expect(sent()).toEqual({ email: "right@example.com", step_up_token: "tok" });
    });

    it.each([
        ["step_up_required", { reason: "step_up" }],
        ["confirmed", { reason: "confirmed" }],
        ["email_taken", { reason: "email_taken" }],
        ["invalid", { reason: "invalid" }],
        ["too_many", { reason: "too_many" }],
        ["send_failed", { reason: "failed" }],
        // The pause without its length is no answer the window could count down.
        ["wait", { reason: "failed" }],
    ])("reads the refusal %s", async (code, expected) => {
        answers(409, { success: false, code, error: "…" });
        expect(await askForConfirmMail()).toEqual({ ok: false, ...expected });
    });

    it("says how long the pause is", async () => {
        answers(429, { success: false, code: "wait", retry_after: 42, error: "…" });
        expect(await askForConfirmMail()).toEqual({ ok: false, reason: "wait", seconds: 42 });
    });

    it("has not gone out when the line drops or the answer cannot be read", async () => {
        fetchMock.mockRejectedValueOnce(new TypeError("Failed to fetch"));
        expect(await askForConfirmMail()).toEqual({ ok: false, reason: "failed" });
        fetchMock.mockResolvedValueOnce(new Response("<html>", { status: 502 }));
        expect(await askForConfirmMail()).toEqual({ ok: false, reason: "failed" });
    });
});

describe("taking up the proof of the email", () => {
    const account = (unproven: boolean) => ({ data: { user: { id: "u1", app_metadata: unproven ? { email_unproven: true } : {} } }, error: null });

    it("renews the session once the mark is gone, so every page knows", async () => {
        getUser.mockResolvedValueOnce(account(false));
        await takeEmailProof();
        expect(refreshSession).toHaveBeenCalledTimes(1);
    });

    it("changes nothing while the mark is there, or without an answer", async () => {
        getUser.mockResolvedValueOnce(account(true));
        await takeEmailProof();
        getUser.mockResolvedValueOnce({ data: { user: null }, error: new Error("Failed to fetch") });
        await takeEmailProof();
        expect(refreshSession).not.toHaveBeenCalled();
    });
});
