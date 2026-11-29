import { planName } from "@scheniders/shared/plans";
import type { Locale } from "@/lib/i18n";
import { settingsHref } from "@/lib/settings-sections";
import type { BranchRoom, BranchStatus, TillPlan } from "@/lib/till/branch-room";
import { formatIQD } from "@/lib/utils";

type Translate = (key: string, vars?: Record<string, string | number>) => string;

export interface BranchRoomCopy {
    /** Where the plan stands, in one line. */
    headline: string;
    /** What one more branch costs and when it is paid, or the plans that run a till. */
    details: string[];
    /** Where the store's admin goes to make room; null when there is room. */
    action: { href: string; label: string } | null;
    /** For a member who cannot buy: who can, and where. */
    askOwner: string | null;
}

/** A plan that runs a till, as the plan picker words it: price, branches included, price of a branch. */
function tillPlanLine(plan: TillPlan, t: Translate, language: Locale): string {
    const parts = [t("shops.branches.planPrice", { plan: planName(plan.plan, language), amount: formatIQD(plan.base_price_iqd, language) })];
    if (plan.pos_branches_included > 0) parts.push(t("plans.posIncluded", { count: plan.pos_branches_included }));
    if (plan.pos_branch_price_iqd !== null) parts.push(t("plans.posBranch", { amount: formatIQD(plan.pos_branch_price_iqd, language) }));
    return parts.join(" · ");
}

/**
 * The words for the branch strip on Till › Shops and for the dialog the add
 * action opens when no branch is left. Prices come from the status, which
 * reads them from plan_limits; nothing here is a number of its own.
 */
export function branchRoomCopy(status: BranchStatus, room: BranchRoom, t: Translate, language: Locale): BranchRoomCopy {
    switch (room.kind) {
        case "unlimited":
            return { headline: t("shops.branches.unlimited", { used: room.used }), details: [], action: null, askOwner: null };
        case "room":
            return {
                headline: t("shops.branches.inUse", { used: room.used, limit: room.limit }),
                // What a branch past the limit costs; the next shop itself takes a free one.
                details: room.price === null ? [] : [t("shops.branches.price", { price: formatIQD(room.price, language) })],
                action: null,
                askOwner: null,
            };
        case "buy":
            return {
                headline: room.limit === 0 ? t("shops.branches.noneIncluded") : t("shops.branches.full", { used: room.used, limit: room.limit }),
                details: [
                    t("shops.branches.price", { price: formatIQD(room.price, language) }),
                    t(status.paid_month ? "shops.branches.chargedNow" : "shops.branches.paidWithPlan"),
                ],
                action: status.can_buy ? { href: settingsHref("billing", "addon-pos_branch"), label: t("shops.branches.buy") } : null,
                askOwner: status.can_buy ? null : t("shops.branches.askOwner"),
            };
        case "upgrade":
            return {
                headline: room.limit === 0 ? t("shops.branches.noPos") : t("shops.branches.full", { used: room.used, limit: room.limit }),
                details: room.plans.length ? [t("shops.branches.tillPlans"), ...room.plans.map((p) => tillPlanLine(p, t, language))] : [],
                action: status.can_buy ? { href: settingsHref("billing", "plans"), label: t("shops.branches.plans") } : null,
                askOwner: status.can_buy ? null : t("shops.branches.askOwnerPlan"),
            };
    }
}
