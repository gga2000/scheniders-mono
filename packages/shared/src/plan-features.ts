// =====================================================================
// Which plan opens which tool (Ali, 2026-12-10)
// =====================================================================
// Start (starter) runs the whole order path for one person. Team (growth)
// opens most tools. Business (professional) holds the standout tools for
// shops that scale. Every tool group has one switch, keyed by the lowest
// plan that opens it.
//
// Since 2026-12-16 the database owns the switches: Ali moves a tool between
// plans on the admin app's plans page (public.plan_features), and can open
// a tool for one shop for up to 30 days (public.shop_feature_overrides).
// The apps ask the database: the merchant app reads my_plan_switches() for
// its own shop (usePlanSwitches), jobs and routes call tenant_has_feature()
// or tenants_with_feature() (apps/platform/lib/plan-gate.ts).
//
// What stays here: the list of switch keys (a new key = a new migration
// that seeds it + a line here; plan-features.test.ts keeps both key lists
// equal), the plan each one started on, and the reading of the database's
// answer. hasFeature() below is that starting rule, for tests and for the
// moment before the database has answered.
//
// What never sits behind a switch: taking, confirming, shipping, delivering
// and returning orders, and the money for them.
//
// A shop in its trial counts as Team at least. Demo, Custom (enterprise) and
// Internal shops open everything.
// =====================================================================

import { z } from "zod";
import { isPlanKey, type PlanKey } from "./plans";

/** The plans that can be sold, lowest first; Custom and Internal sit above. */
export type FeaturePlan = "starter" | "growth" | "professional";

const RANK: Record<PlanKey, number> = {
    starter: 1,
    growth: 2,
    professional: 3,
    enterprise: 4,
    internal: 4,
};

/** The switch keys and the plan each one started on (the database may have moved it since). */
export const PLAN_FEATURES = {
    // Team: run the shop with others, let Fermi do the work, see the why.
    "whatsapp.auto": "growth",
    "whatsapp.broadcast": "growth",
    "shield.report": "growth",
    "carts.recovery": "growth",
    offers: "growth",
    "ads.meta": "growth",
    "products.unlimited": "growth",
    "products.pro": "growth",
    "orders.filters": "growth",
    "orders.bulk": "growth",
    // The Team extras on the Orders page (round 7): pinning orders, the
    // warranty counter, and more order tools as they get their lock.
    "orders.pro": "growth",
    "customers.insights": "growth",
    "store.growth": "growth",
    "store.domain": "growth",
    "store.languages": "growth",
    "store.design": "growth",
    // Start's small allowances (plans phase 2, round 4): 20 basic sections,
    // one ready look, 2 custom pages, 1 discount code switched on at a time.
    "store.sections": "growth",
    "store.looks": "growth",
    "store.pages": "growth",
    "store.discounts": "growth",
    // Start's monthly allowances (round 5), counted per Baghdad month with the
    // numbers on plan_limits: 10 chat photos read into orders, 4 Prime
    // statements imported.
    "orders.screenshots": "growth",
    "prime.statements": "growth",
    "analytics.history": "growth",
    "reports.full": "growth",
    "finance.profit": "growth",
    "expenses.pro": "growth",
    "team.roles": "growth",
    "team.activity": "growth",
    "team.chat": "growth",
    payroll: "growth",
    "prime.reports": "growth",
    "bots.staff": "growth",
    "vault.cloud": "growth",
    // Business: the standout tools.
    "claude.mcp": "professional",
    "store.versions": "professional",
    "price.tests": "professional",
    "loyalty.referrals": "professional",
    "finance.full": "professional",
    "team.performance": "professional",
    "stock.pro": "professional",
    "permissions.custom": "professional",
    "store.css": "professional",
    "ads.pro": "professional",
    "analytics.pro": "professional",
} as const satisfies Record<string, FeaturePlan>;

export type PlanFeature = keyof typeof PLAN_FEATURES;

/**
 * The monthly allowances (public.plan_allowance kinds) and the switch whose
 * upgrade moment each opens when the month is used up.
 */
export const PLAN_ALLOWANCES = {
    screenshot_reads: "orders.screenshots",
    prime_statements: "prime.statements",
} as const satisfies Record<string, PlanFeature>;

export type PlanAllowanceKind = keyof typeof PLAN_ALLOWANCES;

export const PLAN_FEATURE_KEYS = Object.keys(PLAN_FEATURES) as PlanFeature[];

export function isPlanFeature(value: string): value is PlanFeature {
    return Object.prototype.hasOwnProperty.call(PLAN_FEATURES, value);
}

/** The shop as the switches read it: tenants.plan, tenants.status, tenants.is_demo. */
export interface PlanSubject {
    plan: string | null | undefined;
    status?: string | null;
    is_demo?: boolean | null;
}

/**
 * The plan the shop's tools follow. A trial is Team at least, so the shop
 * meets the tools it would lose by picking Start; a demo store shows
 * everything. Same rule as public.tenant_effective_plan().
 */
export function effectivePlan(shop: PlanSubject): PlanKey | null {
    if (shop.is_demo) return "internal";
    if (!isPlanKey(shop.plan)) return null;
    if (shop.status === "trial" && RANK[shop.plan] < RANK.growth) return "growth";
    return shop.plan;
}

/** The plan `feature` started on: the default before the database answers. */
export function featurePlan(feature: PlanFeature): FeaturePlan {
    return PLAN_FEATURES[feature];
}

/** The starting rule: true when the shop's plan opened `feature` before any change on the plans page. An unknown plan opens nothing. */
export function hasFeature(shop: PlanSubject, feature: PlanFeature): boolean {
    const plan = effectivePlan(shop);
    if (!plan) return false;
    return RANK[plan] >= RANK[PLAN_FEATURES[feature]];
}

// ── The database's answer ─────────────────────────────────────────────

const featurePlanSchema = z.enum(["starter", "growth", "professional"]);

/** What public.my_plan_switches(tenant) returns. Keys the app does not know yet are kept out. */
export const planSwitchesSchema = z.object({
    plan: z.string().nullable(),
    switches: z.record(z.string(), z.boolean()),
    needs: z.record(z.string(), featurePlanSchema),
    trying: z.array(z.object({ key: z.string(), on: z.boolean(), until: z.string() })),
});

export type PlanSwitches = z.infer<typeof planSwitchesSchema>;

/** Whether the database opens `feature` for the shop; null when it did not name the switch. */
export function switchOpen(switches: PlanSwitches, feature: PlanFeature): boolean | null {
    const value = switches.switches[feature];
    return typeof value === "boolean" ? value : null;
}

/** The lowest plan that opens `feature` now, as the database says; its starting plan when not named. */
export function switchNeeds(switches: PlanSwitches | null | undefined, feature: PlanFeature): FeaturePlan {
    return switches?.needs[feature] ?? PLAN_FEATURES[feature];
}

/** The end of the shop's try of `feature`, when it is trying it. */
export function switchTryUntil(switches: PlanSwitches | null | undefined, feature: PlanFeature): string | null {
    return switches?.trying.find((t) => t.key === feature && t.on)?.until ?? null;
}
