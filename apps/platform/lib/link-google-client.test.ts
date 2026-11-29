import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const linkIdentity = vi.fn();
vi.mock("@/lib/supabase", () => ({ supabase: { auth: { linkIdentity: (credentials: unknown) => linkIdentity(credentials) } } }));

import { startGoogleLink } from "./link-google-client";

const fetchMock = vi.fn<typeof fetch>();

function answer(status: number, body: unknown) {
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } }));
}

beforeEach(() => {
    vi.stubGlobal("fetch", fetchMock);
    linkIdentity.mockResolvedValue({ data: { url: "https://accounts.google.test" }, error: null });
});

afterEach(() => {
    fetchMock.mockReset();
    linkIdentity.mockReset();
    vi.unstubAllGlobals();
});

describe("startGoogleLink", () => {
    it("asks for a step-up, and does not go to Google, when the server says this session has not proved itself", async () => {
        answer(403, { success: false, error: "step_up_required" });
        expect(await startGoogleLink()).toEqual({ outcome: "step_up" });
        expect(fetchMock.mock.calls[0]?.[0]).toBe("/api/auth/link-google");
        expect(fetchMock.mock.calls[0]?.[1]?.body).toBe("{}");
        expect(linkIdentity).not.toHaveBeenCalled();
    });

    it("sends the step-up proof, then goes to Google back to Settings, marked as a link's return", async () => {
        answer(200, { success: true });
        expect(await startGoogleLink("tok")).toEqual({ outcome: "redirecting" });
        expect(fetchMock.mock.calls[0]?.[1]?.body).toBe(JSON.stringify({ step_up_token: "tok" }));
        expect(linkIdentity).toHaveBeenCalledWith({
            provider: "google",
            options: { redirectTo: `${window.location.origin}/api/auth/callback?link=google&next=${encodeURIComponent("/settings")}` },
        });
    });

    it("fails without going to Google when the server refuses otherwise or cannot be reached", async () => {
        answer(403, { success: false, error: "support_view" });
        expect(await startGoogleLink()).toEqual({ outcome: "failed", message: null });
        fetchMock.mockRejectedValueOnce(new TypeError("offline"));
        expect(await startGoogleLink()).toEqual({ outcome: "failed", message: null });
        expect(linkIdentity).not.toHaveBeenCalled();
    });

    it("passes on Supabase's own refusal to link", async () => {
        answer(200, { success: true });
        linkIdentity.mockResolvedValueOnce({ data: { url: null }, error: { message: "Manual linking is disabled" } });
        expect(await startGoogleLink("tok")).toEqual({ outcome: "failed", message: "Manual linking is disabled" });
    });
});
