import { beforeEach, describe, expect, it, vi } from "vitest";
import { queriesOn, recorded, resetRecording, respond } from "@/lib/__fixtures__/recording-supabase";

const caller = vi.hoisted(() => ({ value: { caller: { userId: "u1", tenantId: "t1", role: "admin" } } as { caller: { userId: string; tenantId: string; role: string } } | { error: string } }));
const allowed = vi.hoisted(() => ({ value: true }));
vi.mock("@/lib/supabase-server", async () => {
    const { recordingSupabase } = await import("@/lib/__fixtures__/recording-supabase");
    return { createSupabaseServiceClient: () => recordingSupabase };
});
vi.mock("@/lib/auth/resolve-order-caller", () => ({ resolveCaller: async () => caller.value }));
vi.mock("@/lib/auth/member-has-permission", () => ({ memberHasPermission: async () => allowed.value }));

import { makeTestOrderRealAction } from "./test-order";

const ORDER = "33333333-3333-4333-8333-333333333333";
const steps = () => queriesOn("orders")[0].ops.filter(({ op }) => op !== "select" && op !== "maybeSingle").map(({ op, args }) => [op, ...args]);

beforeEach(() => {
    resetRecording();
    caller.value = { caller: { userId: "u1", tenantId: "t1", role: "admin" } };
    allowed.value = true;
});

describe("makeTestOrderRealAction", () => {
    it("lifts the mark in the caller's own shop, and only off a store order that carries it", async () => {
        respond(() => ({ data: { id: ORDER, is_test: false, version: 4 }, error: null }));
        expect(await makeTestOrderRealAction(ORDER, "token")).toEqual({ success: true, order: { id: ORDER, is_test: false, version: 4 } });
        // The guide's practice orders, the order form's test fill, the trash and other shops stay as they are.
        expect(steps()).toEqual([
            ["update", { is_test: false }],
            ["eq", "id", ORDER],
            ["eq", "tenant_id", "t1"],
            ["eq", "is_test", true],
            ["eq", "guide_practice", false],
            ["eq", "source", "storefront"],
            ["is", "deleted_at", null],
        ]);
    });

    it("says no when no such test order is left, and does not hide a failed write", async () => {
        respond(() => ({ data: null, error: null }));
        expect(await makeTestOrderRealAction(ORDER, "token")).toEqual({ success: false });
        respond(() => ({ data: null, error: { message: "down" } }));
        await expect(makeTestOrderRealAction(ORDER, "token")).rejects.toThrow("down");
    });

    it.each([
        ["a stranger", () => { caller.value = { error: "Unauthorized" }; }, ORDER],
        ["someone who may not edit orders", () => { allowed.value = false; }, ORDER],
        ["an id that is not one", () => undefined, "1 or true"],
    ])("writes nothing for %s", async (_who, set, id) => {
        set();
        expect(await makeTestOrderRealAction(id, "token")).toEqual({ success: false });
        expect(recorded).toHaveLength(0);
    });
});
