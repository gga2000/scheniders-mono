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
    /** The plan the store is on now (tenants.plan, which the guard reads). */
    plan: z.string(),
    /**
     * The plan waiting for the next payment (a downgrade at the renewal, or the
     * trial or lock pick), set only when it is what holds the store back now:
     * it gives fewer branches than `plan`, or sells none where `plan` does.
     */
    pending_plan: z.string().nullable(),
    /** Self-serve plans that run a till, cheapest first. */
    till_plans: z.array(tillPlanSchema),
});
export type BranchStatus = z.infer<typeof branchStatusSchema>;

/** The query that holds a store's branch status; billing refreshes it after a plan or add-on change. */
export const tillBranchesKey = (tenantId: string | null) => ["till", "branches", tenantId] as const;

/**
 * Where the store stands for its next shop. `pending` names the plan waiting
 * for the next payment when that plan, not the current one, sets the limit.
 */
export type BranchRoom =
    /** The plan sets no limit. */
    | { kind: "unlimited"; used: number }
    /** A branch is free: the add-shop form opens. `price` is what one past the limit would cost. */
    | { kind: "room"; used: number; limit: number; left: number; price: number | null; pending: string | null }
    /**
     * Every branch is in use and more can be bought on the billing page.
     * `needed` is how many before one more shop opens: 1, or more when more
     * shops are open than the limit (after a smaller plan).
     */
    | { kind: "buy"; used: number; limit: number; price: number; needed: number; pending: string | null }
    /** Every branch is in use and the plan waiting for the next payment sells none: staying on the plan opens a shop. */
    | { kind: "pending"; used: number; limit: number; pending: string }
    /** Every branch is in use and the plan sells none: only another plan opens a shop. */
    | { kind: "upgrade"; used: number; limit: number; plans: TillPlan[] };

export function branchRoom(status: BranchStatus): BranchRoom {
    const { used, limit, branch_price_iqd: price, pending_plan: pending } = status;
    if (limit === null) return { kind: "unlimited", used };
    if (used < limit) return { kind: "room", used, limit, left: limit - used, price, pending };
    if (price !== null) return { kind: "buy", used, limit, price, needed: used - limit + 1, pending };
    if (pending !== null) return { kind: "pending", used, limit, pending };
    return { kind: "upgrade", used, limit, plans: status.till_plans };
}

/** Whether adding a shop, or switching one back on, goes through. */
export function hasFreeBranch(room: BranchRoom): boolean {
    return room.kind === "unlimited" || room.kind === "room";
}
