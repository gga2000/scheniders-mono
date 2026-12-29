import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const authedFetch = vi.fn<(input: string, init?: RequestInit) => Promise<Response>>();
vi.mock("@/lib/authed-fetch", () => ({ authedFetch: (input: string, init?: RequestInit) => authedFetch(input, init) }));

import { asksForOwnEmail, asksForStepUp, changeMemberRole, withStepUpToken } from "./team-admin-client";

function answer(status: number, body: unknown) {
    authedFetch.mockResolvedValueOnce(new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } }));
}

beforeEach(() => authedFetch.mockReset());
afterEach(() => vi.clearAllMocks());

describe("team admin client", () => {
    it("tells a step-up refusal from any other", () => {
        expect(asksForStepUp({ error: "…", code: "step_up_required" })).toBe(true);
        expect(asksForStepUp({ error: "Admins only" })).toBe(false);
        expect(asksForStepUp({ code: "team_limit" })).toBe(false);
        expect(asksForStepUp(null)).toBe(false);
    });

    it("tells a refusal over the owner's own email from any other", () => {
        expect(asksForOwnEmail({ success: false, error: "…", code: "email_unproven" })).toBe(true);
        expect(asksForOwnEmail({ error: "…", code: "step_up_required" })).toBe(false);
        expect(asksForOwnEmail({ error: "Admins only" })).toBe(false);
        expect(asksForOwnEmail(null)).toBe(false);
    });

    it("adds the step-up token to a body only when there is one", () => {
        expect(withStepUpToken({ role: "admin" }, undefined)).toEqual({ role: "admin" });
        expect(withStepUpToken({ role: "admin" }, "tok")).toEqual({ role: "admin", step_up_token: "tok" });
    });

    it("changes a role through the server, and asks for the step-up when it says so", async () => {
        answer(200, { success: true, data: { userId: "u1", role: "viewer" } });
        expect(await changeMemberRole("u1", "viewer")).toEqual({ ok: true });
        expect(authedFetch.mock.calls[0]?.[0]).toBe("/api/team/member-role");
        expect(JSON.parse(String(authedFetch.mock.calls[0]?.[1]?.body))).toEqual({ userId: "u1", role: "viewer" });

        answer(403, { success: false, error: "…", code: "step_up_required" });
        expect(await changeMemberRole("u1", "admin")).toEqual({ ok: false, reason: "step_up" });

        answer(200, { success: true, data: { userId: "u1", role: "admin" } });
        expect(await changeMemberRole("u1", "admin", "tok")).toEqual({ ok: true });
        expect(JSON.parse(String(authedFetch.mock.calls[2]?.[1]?.body))).toEqual({ userId: "u1", role: "admin", step_up_token: "tok" });

        answer(404, { success: false, error: "member_not_found" });
        expect(await changeMemberRole("u1", "admin", "tok")).toEqual({ ok: false, reason: "failed" });
    });
});
