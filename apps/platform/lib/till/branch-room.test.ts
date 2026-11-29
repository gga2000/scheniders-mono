import { describe, expect, it } from "vitest";
import { branchRoom, branchStatusSchema, hasFreeBranch, type BranchStatus } from "./branch-room";

// The plans as plan_limits holds them (Fermi B1): Team includes no branch and
// sells them, Business includes one, Start has no POS at all.
const TILL_PLANS = [
    { plan: "growth", base_price_iqd: 25_000, pos_branches_included: 0, pos_branch_price_iqd: 15_000 },
    { plan: "professional", base_price_iqd: 89_000, pos_branches_included: 1, pos_branch_price_iqd: 15_000 },
];

function status(over: Partial<BranchStatus>): BranchStatus {
    return { used: 0, limit: 0, branch_price_iqd: 15_000, paid_month: false, can_buy: true, till_plans: TILL_PLANS, ...over };
}

describe("branchRoom", () => {
    it("Team in the trial (the C4 merchant): no branch included, one can be bought", () => {
        const room = branchRoom(status({ used: 0, limit: 0 }));
        expect(room).toEqual({ kind: "buy", used: 0, limit: 0, price: 15_000 });
        expect(hasFreeBranch(room)).toBe(false);
    });

    it("a bought or included branch still free opens the form", () => {
        const room = branchRoom(status({ used: 1, limit: 2 }));
        expect(room).toEqual({ kind: "room", used: 1, limit: 2, left: 1, price: 15_000 });
        expect(hasFreeBranch(room)).toBe(true);
    });

    it("every branch in use on a plan that sells more: buy one", () => {
        expect(branchRoom(status({ used: 1, limit: 1 })).kind).toBe("buy");
    });

    it("more shops open than the limit (after a smaller plan) is still full", () => {
        expect(branchRoom(status({ used: 3, limit: 1 }))).toEqual({ kind: "buy", used: 3, limit: 1, price: 15_000 });
    });

    it("Start, or a plan that sells no branch: only another plan opens a shop", () => {
        const room = branchRoom(status({ used: 0, limit: 0, branch_price_iqd: null }));
        expect(room).toEqual({ kind: "upgrade", used: 0, limit: 0, plans: TILL_PLANS });
        expect(hasFreeBranch(room)).toBe(false);
    });

    it("no limit (Custom, Internal) always has room", () => {
        const room = branchRoom(status({ used: 7, limit: null, branch_price_iqd: null }));
        expect(room).toEqual({ kind: "unlimited", used: 7 });
        expect(hasFreeBranch(room)).toBe(true);
    });
});

describe("branchStatusSchema", () => {
    it("reads what till_branch_status returns", () => {
        const parsed = branchStatusSchema.parse({
            used: 0,
            limit: null,
            branch_price_iqd: null,
            paid_month: true,
            can_buy: false,
            till_plans: [],
        });
        expect(parsed.limit).toBeNull();
    });

    it("refuses a reply it does not understand, so the page falls back to the form and the guard", () => {
        expect(branchStatusSchema.safeParse({ used: "1", limit: 0 }).success).toBe(false);
    });
});
