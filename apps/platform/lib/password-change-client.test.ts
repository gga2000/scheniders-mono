import { afterEach, describe, expect, it, vi } from "vitest";
import { saveNewPassword } from "./password-change-client";

const fetchMock = vi.fn<typeof fetch>();

function answer(status: number, body: unknown) {
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } }));
    vi.stubGlobal("fetch", fetchMock);
}

afterEach(() => {
    fetchMock.mockReset();
    vi.unstubAllGlobals();
});

describe("saveNewPassword", () => {
    it("sends the step-up proof with the password when it has one", async () => {
        answer(200, { success: true, data: { weak: false, recovered: false, passkeys_removed: 0 } });
        await saveNewPassword("Layla2024!", "tok");
        expect(fetchMock.mock.calls[0]?.[1]?.body).toBe(JSON.stringify({ password: "Layla2024!", step_up_token: "tok" }));

        answer(200, { success: true, data: { weak: false, recovered: false, passkeys_removed: 0 } });
        await saveNewPassword("Layla2024!");
        expect(fetchMock.mock.calls[1]?.[1]?.body).toBe(JSON.stringify({ password: "Layla2024!" }));
    });

    it("says a forgot-password reset set it, and how many passkeys it took off, or that it could not", async () => {
        answer(200, { success: true, data: { weak: false, recovered: true, passkeys_removed: 2 } });
        expect(await saveNewPassword("Layla2024!")).toEqual({ ok: true, recovered: true, passkeysRemoved: 2 });
        answer(200, { success: true, data: { weak: false, recovered: true, passkeys_removed: null } });
        expect(await saveNewPassword("Layla2024!")).toEqual({ ok: true, recovered: true, passkeysRemoved: null });
        answer(200, { success: true, data: { weak: false, recovered: false, passkeys_removed: 0 } });
        expect(await saveNewPassword("Layla2024!", "tok")).toEqual({ ok: true, recovered: false, passkeysRemoved: 0 });
    });

    it("treats a saved answer it cannot read as a plain change", async () => {
        answer(200, { success: true });
        expect(await saveNewPassword("Layla2024!")).toEqual({ ok: true, recovered: false, passkeysRemoved: 0 });
    });

    it("passes on the server's refusal code, step_up_required among them", async () => {
        answer(403, { success: false, code: "step_up_required" });
        expect(await saveNewPassword("Layla2024!")).toEqual({ ok: false, code: "step_up_required", reasons: undefined });
        answer(422, { success: false, code: "weak_password", reasons: ["pwned"] });
        expect(await saveNewPassword("12345678")).toEqual({ ok: false, code: "weak_password", reasons: ["pwned"] });
        answer(502, "Bad gateway");
        expect(await saveNewPassword("Layla2024!")).toEqual({ ok: false, code: "failed", reasons: undefined });
    });
});
