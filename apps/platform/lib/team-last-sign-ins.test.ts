import { beforeEach, describe, expect, it, vi } from "vitest";

// When each member last signed in (new-merchant test C9): the owner who signed
// in with a magic link read «أبداً» (never) on /team and in Settings › Team.

const mocks = vi.hoisted(() => ({ rpc: vi.fn(), reportError: vi.fn() }));
vi.mock("@/lib/supabase", () => ({ supabase: { rpc: mocks.rpc } }));
vi.mock("@/lib/report-error", () => ({ reportError: mocks.reportError }));

import { laterSignIn, loadLastSignIns } from "./team-last-sign-ins";

const STORE = "22222222-2222-4222-8222-222222222222";

beforeEach(() => {
    mocks.rpc.mockReset();
    mocks.reportError.mockReset();
});

describe("laterSignIn", () => {
    it("takes whichever time there is", () => {
        expect(laterSignIn(null, null)).toBeNull();
        expect(laterSignIn(undefined, undefined)).toBeNull();
        expect(laterSignIn("2026-11-29T08:00:00Z", null)).toBe("2026-11-29T08:00:00Z");
        expect(laterSignIn(null, "2026-11-29T08:00:00Z")).toBe("2026-11-29T08:00:00Z");
    });

    it("takes the later of two", () => {
        expect(laterSignIn("2026-11-20T08:00:00Z", "2026-11-29T08:00:00Z")).toBe("2026-11-29T08:00:00Z");
        expect(laterSignIn("2026-11-29T08:00:00Z", "2026-11-20T08:00:00Z")).toBe("2026-11-29T08:00:00Z");
        expect(laterSignIn("2026-11-29T08:00:00Z", "2026-11-29T08:00:00Z")).toBe("2026-11-29T08:00:00Z");
    });

    it("compares the moments, not the text", () => {
        // 10:00 in Baghdad is 07:00 UTC, an hour before 08:00 UTC.
        expect(laterSignIn("2026-11-29T10:00:00+03:00", "2026-11-29T08:00:00+00:00")).toBe("2026-11-29T08:00:00+00:00");
    });
});

describe("loadLastSignIns", () => {
    it("reads the store's members and keeps each one's last sign-in", async () => {
        mocks.rpc.mockResolvedValue({
            data: [
                { user_id: "owner", last_sign_in_at: "2026-11-29T08:00:00+00:00" },
                { user_id: "never-signed-in", last_sign_in_at: null },
            ],
            error: null,
        });

        const signIns = await loadLastSignIns(STORE);

        expect(mocks.rpc).toHaveBeenCalledWith("team_last_sign_ins", { p_tenant_id: STORE });
        expect([...signIns]).toEqual([["owner", "2026-11-29T08:00:00+00:00"]]);
        expect(mocks.reportError).not.toHaveBeenCalled();
    });

    it("an empty store has no times", async () => {
        mocks.rpc.mockResolvedValue({ data: [], error: null });
        expect((await loadLastSignIns(STORE)).size).toBe(0);
    });

    it("a failed read is reported and leaves the screens on the profile's time", async () => {
        const error = { message: "admins only", code: "42501" };
        mocks.rpc.mockResolvedValue({ data: null, error });

        const signIns = await loadLastSignIns(STORE);

        expect(signIns.size).toBe(0);
        expect(mocks.reportError).toHaveBeenCalledWith(error, { tags: { rpc: "team_last_sign_ins" } });
    });

    it("a reply of the wrong shape is an error, not a silent blank", async () => {
        mocks.rpc.mockResolvedValue({ data: [{ user_id: 7, last_sign_in_at: "yesterday" }], error: null });
        await expect(loadLastSignIns(STORE)).rejects.toThrow();
    });
});
