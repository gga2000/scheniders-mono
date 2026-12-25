"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import type { FeaturePlan, PlanFeature } from "@scheniders/shared/plan-features";
import { formatIqdNumber } from "@scheniders/shared";
import { cn } from "@/lib/utils";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { useTenant } from "@/hooks/use-tenant";
import { useBillingLock } from "@/hooks/use-billing-lock";
import { usePlanLimitsList } from "@/hooks/use-billing";
import { useProductCap } from "@/hooks/use-product-cap";
import { choosePlanHref } from "@/lib/billing/lock-routes";
import { PLAN_BUTTON, PLAN_BUTTON_ON_INK, PLAN_BUTTON_SOFT, PLAN_INK_MUTED, PLAN_INK_RAISED } from "./plan-look";

/** The tools whose moment has its own words; the others use the generic lines with the tool's name. */
export const WORDED: ReadonlySet<PlanFeature> = new Set([
    "orders.filters",
    "orders.bulk",
    "orders.pro",
    "orders.screenshots",
    "prime.statements",
    "store.sections",
    "store.looks",
    "store.pages",
    "store.discounts",
    "store.design",
    "store.languages",
    "store.growth",
    "store.domain",
    "store.versions",
    "loyalty.referrals",
    "carts.recovery",
    "analytics.history",
    "analytics.pro",
    "finance.profit",
    "expenses.pro",
    "customers.insights",
    "whatsapp.broadcast",
    "shield.report",
    "whatsapp.auto",
    "ads.meta",
    "reports.full",
    "payroll",
    "team.activity",
    "team.chat",
    "team.roles",
    "bots.staff",
    "vault.cloud",
    "prime.reports",
    "finance.full",
    "team.performance",
    "price.tests",
    "stock.pro",
    "permissions.custom",
]);

/**
 * The price with its per-order fee, and the button that starts the upgrade
 * (or who may start it). On the ink panel or card the button is the accent;
 * on a soft card it is ink with accent words. In the panel it also has
 * «مو هسه»; inline on a page (no `onClose`) it has not.
 */
export function UpgradeActions({
    needs,
    feature,
    onClose,
    tone,
}: {
    needs: FeaturePlan;
    feature: PlanFeature;
    onClose?: () => void;
    tone: "ink" | "soft";
}) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const router = useRouter();
    const { data: tenant } = useTenant();
    const { data: lock } = useBillingLock();
    const { data: plans } = usePlanLimitsList();
    const plan = plans?.find((p) => p.plan === needs) ?? null;
    // Before a payment (the trial, a lock) choosing a plan picks what the next
    // payment buys; in a paid month an upgrade starts at once (change_plan).
    const picks = tenant?.status === "trial" || !!lock?.locked;
    const canChange = lock?.can_pay ?? false;
    const cap = useProductCap();
    const capReached = cap === null || cap.used >= cap.limit;
    const ink = tone === "ink";
    const quiet = ink ? PLAN_INK_MUTED : "text-muted-foreground";
    const second = cn("rounded-2xl px-4 py-3 text-sm font-semibold", ink ? cn(PLAN_INK_RAISED, "transition-colors hover:bg-white/15") : PLAN_BUTTON_SOFT);

    return (
        <div className={cn("space-y-3", onClose && "mt-auto")}>
            {plan && (
                <div data-testid="upgrade-price">
                    <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                        <p dir={dir} className={cn("text-left text-[13px]", quiet)}>
                            {t("gate.price.fee", { n: formatIqdNumber(plan.order_price_iqd) })}
                        </p>
                        <p className="tabular-nums">
                            <span className="text-2xl font-bold tracking-tight">{formatIqdNumber(plan.base_price_iqd)}</span>{" "}
                            <span dir={dir} className={cn("text-[13px]", quiet)}>{t("gate.price.month")}</span>
                        </p>
                    </div>
                    <p dir={dir} className={cn("mt-1 text-left text-xs leading-relaxed", quiet)}>
                        {t(picks ? "gate.price.pickNote" : "gate.price.paidNote")}
                    </p>
                </div>
            )}
            {!canChange && <p dir={dir} className={cn("text-left text-sm", quiet)}>{t("gate.askOwner")}</p>}
            <div className="flex flex-wrap items-center gap-2">
                {canChange && (
                    <button
                        type="button"
                        data-testid="upgrade-move"
                        onClick={() => {
                            onClose?.();
                            router.push(choosePlanHref(needs));
                        }}
                        className={cn("min-w-0 flex-1 rounded-2xl px-5 py-3 text-[15px] font-bold", ink ? PLAN_BUTTON_ON_INK : PLAN_BUTTON)}
                    >
                        {t(`gate.move.${needs}`)}
                    </button>
                )}
                {!onClose ? null : feature === "products.unlimited" && capReached ? (
                    <Link href="/products" onClick={onClose} className={second}>
                        {t("gate.products.archive")}
                    </Link>
                ) : (
                    <button type="button" onClick={onClose} className={second}>
                        {t("gate.notNow")}
                    </button>
                )}
            </div>
        </div>
    );
}
