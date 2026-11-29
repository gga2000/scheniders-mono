import { z } from "zod";

// POS branches for Till › Shops (new-merchant test C4): what the plan gives,
// what one more costs, and so what the add-shop action does. The numbers come
// from till_branch_status, which reads them where the database enforces and
// charges them (tenant_branch_limit, shop_branch_guard, set_addon_quantity),
// so the page and the guard cannot disagree.

const tillPlanSchema = z.object({
    plan: z.string(),
    base_price_iqd: z.number().int().nonnegative(),
    /** -1 = no limit. */
    pos_branches_included: z.number().int(),
    pos_branch_price_iqd: z.number().int().nonnegative().nullable(),
});
export type TillPlan = z.infer<typeof tillPlanSchema>;

export const branchStatusSchema = z.object({
    /** Active shops: an active shop is a POS branch. */
    used: z.number().int().nonnegative(),
    /** What shop_branch_guard checks; null = no limit. */
    limit: z.number().int().nonnegative().nullable(),
    /** One more branch a month; null when buying one would not lift the limit. */
    branch_price_iqd: z.number().int().nonnegative().nullable(),
    /** More branches are charged now for the rest of the month (false in the trial or a lock). */
    paid_month: z.boolean(),
    /** The caller is the store's admin, who buys on the billing page. */
    can_buy: z.boolean(),
    /** Self-serve plans that run a till, cheapest first. */
    till_plans: z.array(tillPlanSchema),
});
export type BranchStatus = z.infer<typeof branchStatusSchema>;

/** The query that holds a store's branch status; billing refreshes it after a plan or add-on change. */
export const tillBranchesKey = (tenantId: string | null) => ["till", "branches", tenantId] as const;

export type BranchRoom =
    /** The plan sets no limit. */
    | { kind: "unlimited"; used: number }
    /** A branch is free: the add-shop form opens. `price` is what one past the limit would cost. */
    | { kind: "room"; used: number; limit: number; left: number; price: number | null }
    /** Every branch is in use and one more can be bought on the billing page. */
    | { kind: "buy"; used: number; limit: number; price: number }
    /** Every branch is in use and the plan sells none: only another plan opens a shop. */
    | { kind: "upgrade"; used: number; limit: number; plans: TillPlan[] };

export function branchRoom(status: BranchStatus): BranchRoom {
    const { used, limit, branch_price_iqd: price } = status;
    if (limit === null) return { kind: "unlimited", used };
    if (used < limit) return { kind: "room", used, limit, left: limit - used, price };
    if (price !== null) return { kind: "buy", used, limit, price };
    return { kind: "upgrade", used, limit, plans: status.till_plans };
}

/** Whether adding a shop, or switching one back on, goes through. */
export function hasFreeBranch(room: BranchRoom): boolean {
    return room.kind === "unlimited" || room.kind === "room";
}
