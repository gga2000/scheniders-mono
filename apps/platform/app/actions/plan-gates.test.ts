import { beforeEach, describe, expect, it, vi } from "vitest";

/*
 * Server checks behind phase 2's locks (Ali, 2026-12-11 "go"): a new cloud
 * copy needs Team (vault.cloud) and a new per-person exception needs Business
 * (permissions.custom). Taking an exception away stays open on every plan,
 * so a shop that moved down can tidy up (freeze, never take away).
 */

const state = vi.hoisted(() => ({
    allowed: false,
    asked: [] as string[],
    writes: [] as string[],
}));

vi.mock("@/lib/plan-gate", () => ({
    shopHasFeature: async (_db: unknown, _tenantId: string, feature: string) => {
        state.asked.push(feature);
        return { ok: true, allowed: state.allowed };
    },
    planLockedBody: (feature: string) => ({ error: "plan_feature_locked", feature }),
}));
vi.mock("@/lib/auth/resolve-order-caller", () => ({
    resolveCaller: async () => ({ caller: { tenantId: "t1", role: "admin", userId: "u1" } }),
}));
vi.mock("@/lib/auth/require-action-caller", () => ({
    requireAdminOverUser: async () => ({ ok: true, tenantId: "t1" }),
    requirePlatformAdmin: async () => ({ ok: true }),
}));
vi.mock("@/lib/supabase-server", () => ({
    createSupabaseServiceClient: () => ({
        from: (table: string) => {
            const write = () => {
                state.writes.push(table);
                return Promise.resolve({ error: null });
            };
            return { upsert: write, delete: () => ({ match: write }) };
        },
        storage: {
            from: () => ({
                list: async () => ({ data: [], error: null }),
                createSignedUploadUrl: async (path: string) => {
                    state.writes.push("vault");
                    return { data: { path, token: "tok" }, error: null };
                },
            }),
        },
    }),
}));

const { prepareCloudUploadAction } = await import("./vault");
const { toggleUserOverrideAction } = await import("./permissions");

beforeEach(() => {
    state.allowed = false;
    state.asked = [];
    state.writes = [];
});

describe("cloud backup and the plan", () => {
    it("refuses a new cloud copy on Start", async () => {
        expect(await prepareCloudUploadAction("token")).toEqual({ success: false, error: "plan_feature_locked" });
        expect(state.asked).toEqual(["vault.cloud"]);
        expect(state.writes).toEqual([]);
    });

    it("opens the upload on Team", async () => {
        state.allowed = true;
        const res = await prepareCloudUploadAction("token");
        expect(res.success).toBe(true);
        expect(state.writes).toEqual(["vault"]);
    });
});

describe("per-person exceptions and the plan", () => {
    it("refuses a new exception below Business", async () => {
        for (const grant of [true, false]) {
            expect(await toggleUserOverrideAction("m1", "orders.view", grant, "token")).toEqual({
                success: false,
                error: "plan_feature_locked",
            });
        }
        expect(state.writes).toEqual([]);
    });

    it("always lets the shop take an exception away", async () => {
        expect(await toggleUserOverrideAction("m1", "orders.view", null, "token")).toEqual({ success: true });
        expect(state.asked).toEqual([]);
        expect(state.writes).toEqual(["user_permissions"]);
    });

    it("saves a new exception on Business", async () => {
        state.allowed = true;
        expect(await toggleUserOverrideAction("m1", "orders.view", true, "token")).toEqual({ success: true });
        expect(state.writes).toEqual(["user_permissions"]);
    });
});
