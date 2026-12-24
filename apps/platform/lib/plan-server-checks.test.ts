import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { PLAN_FEATURE_KEYS, type PlanFeature } from "@scheniders/shared/plan-features";
import { planLockedFeature } from "./plan-lock";

/**
 * Where each paid tool is checked away from the screen (merchant app audit,
 * E-01): a file that asks for the tool by its key, or the reason the screen
 * is enough. A new key needs a line here.
 */
const LOCK = "migration:plan_tools_server_lock";
const OWN_ROWS = "only arranges rows the shop may read on every plan";
const STORE_LOOK = "store looks and layout: the store runs what was published, nothing is charged or sent";

type Check = { checkedIn: string } | { screenOnly: string };

const CHECKS: Record<PlanFeature, Check> = {
    "whatsapp.auto": { checkedIn: "lib/whatsapp-dispatcher.ts" },
    "whatsapp.broadcast": { screenOnly: "opens the shop's own WhatsApp chat by chat; Fermi sends nothing" },
    "shield.report": { checkedIn: "migration:shield_stops_counting_at_300" },
    "carts.recovery": { checkedIn: "app/api/cron/abandoned-cart-recovery/route.ts" },
    offers: { checkedIn: LOCK },
    "ads.meta": { checkedIn: "app/api/settings/meta-ads/route.ts" },
    "products.unlimited": { screenOnly: "the product cap is a number: trigger enforce_plan_product_cap" },
    "products.pro": { screenOnly: "no screen uses this switch yet" },
    "orders.filters": { screenOnly: OWN_ROWS },
    "orders.bulk": { screenOnly: "repeats the single order action, which every plan has" },
    "orders.pro": { screenOnly: OWN_ROWS },
    "customers.insights": { screenOnly: OWN_ROWS },
    "store.growth": { checkedIn: LOCK },
    "store.domain": { checkedIn: "migration:plan_store_domain" },
    "store.languages": { screenOnly: STORE_LOOK },
    "store.design": { screenOnly: STORE_LOOK },
    "store.sections": { screenOnly: STORE_LOOK },
    "store.looks": { screenOnly: STORE_LOOK },
    "store.pages": { screenOnly: STORE_LOOK },
    "store.discounts": { screenOnly: "every plan has discount codes; the switch only counts how many run at once" },
    "orders.screenshots": { screenOnly: "the monthly count is a number: take_screenshot_read, called by the server (lib/plan-allowance.ts)" },
    "prime.statements": { screenOnly: "the monthly count is a number: trigger enforce_plan_statement_limit" },
    "analytics.history": { screenOnly: OWN_ROWS },
    "reports.full": { screenOnly: OWN_ROWS },
    "finance.profit": { screenOnly: OWN_ROWS },
    "expenses.pro": { checkedIn: LOCK },
    "team.roles": { screenOnly: "the switch only shows the access settings; seats and roles have their own guards" },
    "team.activity": { checkedIn: LOCK },
    "team.chat": { checkedIn: LOCK },
    payroll: { checkedIn: "migration:merchant_app_audit_round_2" },
    "prime.reports": { screenOnly: OWN_ROWS },
    "bots.staff": { checkedIn: "lib/staff-alerts.ts" },
    "vault.cloud": { checkedIn: "app/actions/vault.ts" },
    "claude.mcp": { checkedIn: "lib/mcp/caller.ts" },
    "store.versions": { checkedIn: LOCK },
    "price.tests": { checkedIn: LOCK },
    "loyalty.referrals": { checkedIn: LOCK },
    "finance.full": { screenOnly: OWN_ROWS },
    "team.performance": { checkedIn: LOCK },
    "stock.pro": { checkedIn: LOCK },
    "permissions.custom": { checkedIn: "app/actions/permissions.ts" },
    "store.css": { screenOnly: "no screen uses this switch yet" },
    "ads.pro": { screenOnly: "a mark on ads the shop already sees; ads.meta guards the sync" },
    "analytics.pro": { checkedIn: LOCK },
};

const PLATFORM = join(__dirname, "..");
const MIGRATIONS = join(__dirname, "../../../packages/supabase/migrations");

function source(where: string): string {
    if (!where.startsWith("migration:")) return existsSync(join(PLATFORM, where)) ? readFileSync(join(PLATFORM, where), "utf8") : "";
    const name = `_${where.slice("migration:".length)}.sql`;
    const file = readdirSync(MIGRATIONS).find((f) => f.endsWith(name));
    return file ? readFileSync(join(MIGRATIONS, file), "utf8") : "";
}

describe("every paid tool says where the server checks it", () => {
    it("has one line per switch key", () => {
        expect(Object.keys(CHECKS).sort()).toEqual([...PLAN_FEATURE_KEYS].sort());
    });

    it.each(PLAN_FEATURE_KEYS)("%s", (key) => {
        const check = CHECKS[key];
        if ("screenOnly" in check) expect(check.screenOnly).not.toBe("");
        else expect(source(check.checkedIn)).toMatch(new RegExp(`["']${key.replace(".", "\\.")}["']`));
    });
});

describe("planLockedFeature", () => {
    it("names the tool the database refused", () => {
        expect(planLockedFeature({ message: "plan_locked_loyalty.referrals" })).toBe("loyalty.referrals");
        expect(planLockedFeature({ message: "plan_locked_payroll" })).toBe("payroll");
    });
    it("leaves every other error alone", () => {
        expect(planLockedFeature({ message: "config_conflict" })).toBeNull();
        expect(planLockedFeature({ message: "plan_locked_nothing" })).toBeNull();
        expect(planLockedFeature(null)).toBeNull();
    });
});
