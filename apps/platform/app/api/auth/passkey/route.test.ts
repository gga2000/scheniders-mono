import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
    session: { user: { id: "u1" }, sessionId: "s1", passwordSignedInAt: null as number | null } as { user: { id: string }; sessionId: string; passwordSignedInAt: number | null } | null,
    proof: { proofId: "p1" } as { proofId: string | null } | null,
    deleted: [] as Array<[string, string]>,
    spendCalls: [] as Array<string | undefined>,
    released: 0,
}));

vi.mock("@/lib/job-monitor", () => ({ withFailureReport: (_job: string, handler: unknown) => handler }));
vi.mock("@/lib/auth/own-page-write", () => ({ refuseCrossSiteWrite: () => null }));
vi.mock("@/lib/supabase-server", () => ({
    createSupabaseServerClient: async () => ({ auth: { getUser: async () => ({ data: { user: { id: "u1" } } }) } }),
    createSupabaseServiceClient: () => ({
        from: () => ({
            delete: () => ({
                eq: (_c: string, id: string) => ({
                    eq: async (_d: string, userId: string) => {
                        state.deleted.push([id, userId]);
                        return { error: null };
                    },
                }),
            }),
        }),
    }),
}));
vi.mock("@/lib/auth/step-up", () => ({
    STEP_UP_REQUIRED: "step_up_required",
    readSignedInSession: async () => state.session,
    spendFreshProof: async (_s: unknown, _sess: unknown, token: string | undefined) => {
        state.spendCalls.push(token);
        return state.proof;
    },
    withSpentProof: async (_s: unknown, _proof: unknown, change: () => Promise<{ ok: boolean }>) => {
        const answer = await change();
        if (!answer.ok) state.released += 1;
        return answer;
    },
}));

import { DELETE } from "./route";

const ID = "11111111-1111-4111-8111-111111111111";
const del = (headers: Record<string, string> = {}) => DELETE(new NextRequest(`http://localhost/api/auth/passkey?id=${ID}`, { method: "DELETE", headers }));

beforeEach(() => {
    state.session = { user: { id: "u1" }, sessionId: "s1", passwordSignedInAt: null };
    state.proof = { proofId: "p1" };
    state.deleted = [];
    state.spendCalls = [];
    state.released = 0;
});

describe("DELETE /api/auth/passkey (R4-AUTH-04)", () => {
    it("answers step_up_required and removes nothing without a fresh proof", async () => {
        state.proof = null;
        const res = await del();
        expect(res.status).toBe(403);
        expect(await res.json()).toEqual({ success: false, error: "step_up_required" });
        expect(state.deleted).toEqual([]);
    });

    it("removes the caller's own passkey once the proof from the header holds", async () => {
        const res = await del({ "x-step-up-token": "tok" });
        expect(res.status).toBe(200);
        expect(state.spendCalls).toEqual(["tok"]);
        expect(state.deleted).toEqual([[ID, "u1"]]);
    });

    it("is for a signed-in user only", async () => {
        state.session = null;
        expect((await del()).status).toBe(401);
    });
});
