import { describe, expect, it } from "vitest";
import { planLockedBody, shopHasFeature, shopsWithFeature } from "./plan-gate";
import type { createSupabaseServiceClient } from "@/lib/supabase-server";

type Shop = { id: string; plan: string; status: string; is_demo: boolean };
type Reply = { data: Shop[] | Shop | null; error: { message: string } | null };

/** A tenants-only stand-in for the service client: `.in(...)` and `.eq(...).maybeSingle()`. */
function fakeDb(reply: Reply) {
    const query = {
        select: () => query,
        in: () => Promise.resolve(reply),
        eq: () => query,
        maybeSingle: () => Promise.resolve(reply),
    };
    return { from: () => query } as unknown as ReturnType<typeof createSupabaseServiceClient>;
}

const shops: Shop[] = [
    { id: "start", plan: "starter", status: "active", is_demo: false },
    { id: "start-trial", plan: "starter", status: "trial", is_demo: false },
    { id: "team", plan: "growth", status: "active", is_demo: false },
    { id: "business", plan: "professional", status: "active", is_demo: false },
    { id: "demo", plan: "starter", status: "active", is_demo: true },
];

describe("shopsWithFeature", () => {
    it("keeps the shops whose plan opens the tool: a trial counts as Team, the demo store as the house", async () => {
        const team = await shopsWithFeature(fakeDb({ data: shops, error: null }), shops.map((s) => s.id), "whatsapp.auto");
        expect([...team].sort()).toEqual(["business", "demo", "start-trial", "team"]);
        const business = await shopsWithFeature(fakeDb({ data: shops, error: null }), shops.map((s) => s.id), "claude.mcp");
        expect([...business].sort()).toEqual(["business", "demo"]);
    });

    it("asks nothing for no shops, and throws when the shops can't be read", async () => {
        expect((await shopsWithFeature(fakeDb({ data: null, error: null }), [], "ads.meta")).size).toBe(0);
        await expect(shopsWithFeature(fakeDb({ data: null, error: { message: "down" } }), ["team"], "ads.meta")).rejects.toThrow("down");
    });
});

describe("shopHasFeature", () => {
    it("answers for one shop, and says no for a shop that isn't there", async () => {
        expect(await shopHasFeature(fakeDb({ data: shops[0], error: null }), "start", "carts.recovery")).toEqual({ ok: true, allowed: false });
        expect(await shopHasFeature(fakeDb({ data: shops[2], error: null }), "team", "carts.recovery")).toEqual({ ok: true, allowed: true });
        expect(await shopHasFeature(fakeDb({ data: null, error: null }), "gone", "carts.recovery")).toEqual({ ok: true, allowed: false });
    });

    it("hands back a read error instead of guessing", async () => {
        expect(await shopHasFeature(fakeDb({ data: null, error: { message: "down" } }), "team", "offers")).toEqual({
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
