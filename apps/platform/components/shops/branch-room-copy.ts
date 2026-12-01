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
    /** What the add action carries when no branch is left: the monthly cost of the room, or that a plan is needed. */
    chip: string | null;
    /** The title of the dialog the add action opens when no branch is left; null when there is room. */
    dialogTitle: string | null;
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
 *
 * A plan waiting for the next payment (a downgrade at the renewal, or the
 * trial pick) caps the store now too. When it is what holds the store back,
 * the words name it and say how to stay on the plan, instead of telling a
 * store on Business that its plan has no POS (C4 review).
 */
export function branchRoomCopy(status: BranchStatus, room: BranchRoom, t: Translate, language: Locale): BranchRoomCopy {
    const money = (amount: number) => formatIQD(amount, language);
    const name = (plan: string) => planName(plan, language);
    // More shops open than the limit (after a smaller plan) reads as such, not "2 of 1".
    const countHeadline = (r: { used: number; limit: number }) =>
        r.used > r.limit ? t("shops.branches.over", { used: r.used, limit: r.limit }) : t("shops.branches.full", { used: r.used, limit: r.limit });
    // Whose limit it is, unless the headline already said, and how to keep the
    // plan: only for the admin, and only for a plan the picker offers.
    const pendingLines = (pending: string, named: boolean) => [
        ...(named ? [] : [t("shops.branches.pendingLimit", { plan: name(pending) })]),
        ...(status.can_buy && status.till_plans.some((p) => p.plan === status.plan) ? [t("shops.branches.keepPlan", { plan: name(status.plan) })] : []),
    ];
    // Keys stay literal at each t() call, so the till key check reads them.
    const toBilling = (focus: "addon-pos_branch" | "plans", label: string) => (status.can_buy ? { href: settingsHref("billing", focus), label } : null);
    const ownerOnly = (line: string) => (status.can_buy ? null : line);

    switch (room.kind) {
        case "unlimited":
            return { headline: t("shops.branches.unlimited", { used: room.used }), details: [], action: null, askOwner: null, chip: null, dialogTitle: null };
        case "room":
            return {
                headline: t("shops.branches.inUse", { used: room.used, limit: room.limit }),
                details: [
                    // What a branch past the limit costs; the next shop itself takes a free one.
                    ...(room.price === null ? [] : [t("shops.branches.price", { price: money(room.price) })]),
                    ...(room.pending ? [t("shops.branches.pendingLimit", { plan: name(room.pending) })] : []),
                ],
                action: null,
                askOwner: null,
                chip: null,
                dialogTitle: null,
            };
        case "buy": {
            // No branch at all and none open: say what the plan includes, and whose plan it is.
            const noBranch = room.limit === 0 && room.used === 0;
            const namesPending = noBranch && room.pending !== null;
            return {
                headline: !noBranch
                    ? countHeadline(room)
                    : room.pending
                      ? t("shops.branches.pendingNoneIncluded", { plan: name(room.pending) })
                      : t("shops.branches.noneIncluded"),
                details: [
                    t("shops.branches.price", { price: money(room.price) }),
                    ...(room.needed > 1 ? [t("shops.branches.needed", { count: room.needed, amount: money(room.price * room.needed) })] : []),
                    t(status.paid_month ? "shops.branches.chargedNow" : "shops.branches.paidWithPlan"),
                    ...(room.pending ? pendingLines(room.pending, namesPending) : []),
                ],
                action: toBilling("addon-pos_branch", t("shops.branches.buy")),
                askOwner: ownerOnly(t("shops.branches.askOwner")),
                chip: t("plans.month", { amount: money(room.price * room.needed) }),
                dialogTitle: t(room.needed > 1 ? "shops.branches.dialog.buyTitleMany" : "shops.branches.dialog.buyTitle"),
            };
        }
        case "pending": {
            const namesPending = room.limit === 0 && room.used === 0;
            return {
                headline: namesPending ? t("shops.branches.pendingNoPos", { plan: name(room.pending) }) : countHeadline(room),
                details: pendingLines(room.pending, namesPending),
                action: toBilling("plans", t("shops.branches.plans")),
                askOwner: ownerOnly(t("shops.branches.askOwnerPlan")),
                chip: t("shops.branches.needsPlan"),
                dialogTitle: t("shops.branches.dialog.pendingTitle"),
            };
        }
        case "upgrade":
            return {
                headline: room.limit === 0 ? t("shops.branches.noPos") : countHeadline(room),
                details: room.plans.length ? [t("shops.branches.tillPlans"), ...room.plans.map((p) => tillPlanLine(p, t, language))] : [],
                action: toBilling("plans", t("shops.branches.plans")),
                askOwner: ownerOnly(t("shops.branches.askOwnerPlan")),
                chip: t("shops.branches.needsPlan"),
                dialogTitle: t("shops.branches.dialog.planTitle"),
            };
    }
}
