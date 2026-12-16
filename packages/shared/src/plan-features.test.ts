import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
    effectivePlan,
    featurePlan,
    hasFeature,
    PLAN_FEATURE_KEYS,
    PLAN_FEATURES,
    planSwitchesSchema,
    switchNeeds,
    switchOpen,
    switchTryUntil,
} from "./plan-features";

const MIGRATIONS = path.resolve(__dirname, "../../supabase/migrations");

/** The plan_features rows the newest migration that seeds them writes. */
function seededRows(): Record<string, string> {
    const files = readdirSync(MIGRATIONS)
        .filter((name) => /^\d{14}_.*\.sql$/.test(name))
        .sort();
    let rows: Record<string, string> | null = null;
    for (const name of files) {
        const sql = readFileSync(path.join(MIGRATIONS, name), "utf8");
        const insert = /INSERT INTO public\.plan_features \(feature_key, min_plan\) VALUES([\s\S]*?)ON CONFLICT/.exec(sql);
        if (!insert) continue;
        rows = Object.fromEntries([...insert[1].matchAll(/\('([a-z.]+)', '([a-z]+)'\)/g)].map((m) => [m[1], m[2]]));
    }
    if (!rows) throw new Error("No migration seeds public.plan_features");
    return rows;
}

describe("plan switches", () => {
    it("hold the same keys as the database rows", () => {
        // The plan of each key is the database's (the admin app's plans page
        // moves it); the keys must match so every switch has a name here.
        expect(Object.keys(seededRows()).sort()).toEqual([...PLAN_FEATURE_KEYS].sort());
    });

    it("start on the plan the newest seed gave them", () => {
        expect(seededRows()).toEqual({ ...PLAN_FEATURES });
    });

    it("read the database's answer, falling back to the starting plan", () => {
        const answer = planSwitchesSchema.parse({
            plan: "starter",
            switches: { offers: true, "price.tests": false },
            needs: { offers: "professional" },
            trying: [{ key: "offers", on: true, until: "2026-12-30T00:00:00Z" }],
        });
        expect(switchOpen(answer, "offers")).toBe(true);
        expect(switchOpen(answer, "price.tests")).toBe(false);
        expect(switchOpen(answer, "claude.mcp")).toBeNull();
        expect(switchNeeds(answer, "offers")).toBe("professional");
        expect(switchNeeds(answer, "claude.mcp")).toBe("professional");
        expect(switchNeeds(null, "whatsapp.auto")).toBe("growth");
        expect(switchTryUntil(answer, "offers")).toBe("2026-12-30T00:00:00Z");
        expect(switchTryUntil(answer, "price.tests")).toBeNull();
    });

    it("a trial is Team at least, a demo store opens everything", () => {
        expect(effectivePlan({ plan: "starter", status: "trial" })).toBe("growth");
        expect(effectivePlan({ plan: "professional", status: "trial" })).toBe("professional");
        expect(effectivePlan({ plan: "starter", status: "active" })).toBe("starter");
        expect(effectivePlan({ plan: "starter", status: "active", is_demo: true })).toBe("internal");
        expect(effectivePlan({ plan: "nonsense", status: "active" })).toBeNull();
    });

    it("Start opens no switch; Team opens Team's; Business, Custom and Internal open all", () => {
        for (const key of PLAN_FEATURE_KEYS) {
            expect(hasFeature({ plan: "starter", status: "active" }, key)).toBe(false);
            expect(hasFeature({ plan: "growth", status: "active" }, key)).toBe(featurePlan(key) === "growth");
            expect(hasFeature({ plan: "professional", status: "active" }, key)).toBe(true);
            expect(hasFeature({ plan: "enterprise", status: "active" }, key)).toBe(true);
            expect(hasFeature({ plan: "internal", status: "active" }, key)).toBe(true);
        }
    });

    it("a trial on Start meets Team's tools but not Business's", () => {
        expect(hasFeature({ plan: "starter", status: "trial" }, "whatsapp.auto")).toBe(true);
        expect(hasFeature({ plan: "starter", status: "trial" }, "claude.mcp")).toBe(false);
    });

    it("an unknown plan opens nothing", () => {
        expect(hasFeature({ plan: null }, "offers")).toBe(false);
        expect(hasFeature({ plan: undefined, status: "trial" }, "offers")).toBe(false);
    });
});
