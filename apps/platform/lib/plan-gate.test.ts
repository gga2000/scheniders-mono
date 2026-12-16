import { describe, expect, it } from "vitest";
import { planLockedBody, shopHasFeature, shopsWithFeature } from "./plan-gate";
import type { createSupabaseServiceClient } from "@/lib/supabase-server";

type Reply = { data: unknown; error: { message: string } | null };
type Call = { fn: string; args: Record<string, unknown> };

/** A stand-in for the service client that answers every rpc with `reply` and records the calls. */
function fakeDb(reply: Reply) {
    const calls: Call[] = [];
    const db = {
        rpc: (fn: string, args: Record<string, unknown>) => {
            calls.push({ fn, args });
            return Promise.resolve(reply);
        },
    } as unknown as ReturnType<typeof createSupabaseServiceClient>;
    return { db, calls };
}

describe("shopsWithFeature", () => {
    it("asks the database once for the shops that may run the tool (plan or a try)", async () => {
        const { db, calls } = fakeDb({ data: ["team", "business"], error: null });
        const open = await shopsWithFeature(db, ["start", "team", "business", "team"], "whatsapp.auto");
        expect([...open].sort()).toEqual(["business", "team"]);
        expect(calls).toEqual([{ fn: "tenants_with_feature", args: { p_tenant_ids: ["start", "team", "business"], p_key: "whatsapp.auto" } }]);
    });

    it("asks nothing for no shops, and throws when the database can't answer", async () => {
        const none = fakeDb({ data: null, error: null });
        expect((await shopsWithFeature(none.db, [], "ads.meta")).size).toBe(0);
        expect(none.calls).toEqual([]);
        await expect(shopsWithFeature(fakeDb({ data: null, error: { message: "down" } }).db, ["team"], "ads.meta")).rejects.toThrow("down");
    });
});

describe("shopHasFeature", () => {
    it("answers for one shop with the database's yes or no", async () => {
        const yes = fakeDb({ data: true, error: null });
        expect(await shopHasFeature(yes.db, "team", "carts.recovery")).toEqual({ ok: true, allowed: true });
        expect(yes.calls).toEqual([{ fn: "tenant_has_feature", args: { p_tenant_id: "team", p_key: "carts.recovery" } }]);
        expect(await shopHasFeature(fakeDb({ data: false, error: null }).db, "start", "carts.recovery")).toEqual({ ok: true, allowed: false });
        expect(await shopHasFeature(fakeDb({ data: null, error: null }).db, "gone", "carts.recovery")).toEqual({ ok: true, allowed: false });
    });

    it("hands back a read error instead of guessing", async () => {
        expect(await shopHasFeature(fakeDb({ data: null, error: { message: "down" } }).db, "team", "offers")).toEqual({
            ok: false,
            error: "Could not read the shop's plan: down",
        });
    });
});

describe("planLockedBody", () => {
    it("names the tool so the screen can open the right upgrade panel", () => {
        expect(planLockedBody("ads.meta")).toEqual({ error: "plan_feature_locked", feature: "ads.meta" });
    });
});
