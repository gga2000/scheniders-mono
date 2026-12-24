"use client";

import { useState } from "react";
import { Calculator, Check, Clock, Handshake, MessageCircle, Monitor, Package, Plus, ShieldCheck, Sparkles, Star, Store, Truck, UserPlus, Users } from "lucide-react";
import { effectivePlan } from "@scheniders/shared/plan-features";
import { formatIqdNumber } from "@scheniders/shared";
import { monthlyTotal, planName } from "@scheniders/shared/plans";
import { cn, formatIQD } from "@/lib/utils";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { useSupportStore } from "@/store/use-support-store";
import { useTenant } from "@/hooks/use-tenant";
import { usePlanGateNumber } from "@/hooks/use-plan-gate-numbers";
import type { PlanLimitsData } from "@/hooks/use-billing";
import { PLAN_BUTTON_ON_INK, PLAN_HIGHLIGHTS, PLAN_INK, PLAN_INK_MUTED, PLAN_INK_RAISED } from "@/components/plans/plan-look";
import { formatBillingDate } from "./billing-format";

/** Where the shop stands, which decides what choosing a plan does (change_plan). */
export type PlanMode = "trial" | "locked" | "paid";

const DEFAULT_ORDERS = 300;
const MAX_ORDERS = 100_000;

/**
 * The plans a merchant can pick (plan_limits.self_serve), side by side, with a
 * calculator for what a month costs at their number of delivered orders, and
 * Custom as "contact us". Choosing opens the confirm dialog; nothing changes
 * from here.
 */
export function PlanPicker({
    plans,
    currentPlan,
    pendingPlan,
    pendingAt,
    mode,
    canChange,
    onChoose,
}: {
    plans: PlanLimitsData[];
    /** subscriptions.plan */
    currentPlan: string | null;
    /** subscriptions.pending_plan: the trial or lock pick, or a downgrade waiting for the renewal. */
    pendingPlan: string | null;
    pendingAt: string | null;
    mode: PlanMode;
    canChange: boolean;
    onChoose: (plan: string) => void;
}) {
    const { t, language } = useLanguage();
    const [ordersText, setOrdersText] = useState(String(DEFAULT_ORDERS));
    const orders = Math.min(MAX_ORDERS, Number.parseInt(ordersText, 10) || 0);
    const selfServe = plans.filter((p) => p.self_serve);
    const custom = plans.find((p) => p.plan === "enterprise");
    // Before a payment the pick is what the next payment buys; in a paid month
    // the shop is on its plan and a smaller one may be waiting for the renewal.
    const chosen = mode === "paid" ? currentPlan : (pendingPlan ?? currentPlan);

    if (selfServe.length === 0) return null;

    return (
        <section className="pastel-card p-6" data-testid="plan-picker" data-setting="plans">
            <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
                <div>
                    <h3 className="text-base font-semibold text-foreground">{t("plans.title")}</h3>
                    <p className="mt-1 text-sm text-muted-foreground">
                        <bdi>{t(mode === "paid" ? "plans.subtitle" : mode === "locked" ? "plans.subtitleLocked" : "plans.subtitleTrial")}</bdi>
                    </p>
                </div>
                <label className="flex items-center gap-3 rounded-xl border border-(--card-border) bg-muted/20 px-3 py-2">
                    <Calculator className="h-4 w-4 shrink-0 text-muted-foreground" />
                    <span className="text-sm font-medium text-foreground"><bdi>{t("plans.calc.label")}</bdi></span>
                    <input
                        type="number"
                        inputMode="numeric"
                        min={0}
                        max={MAX_ORDERS}
                        step={50}
                        value={ordersText}
                        onChange={(e) => setOrdersText(e.target.value.replace(/[^\d]/g, ""))}
                        className="w-24 rounded-lg border border-(--card-border) bg-background px-2 py-1 text-sm font-semibold tabular-nums text-foreground"
                        data-testid="plan-calc-orders"
                    />
                </label>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                {selfServe.map((plan) => {
                    const isChosen = plan.plan === chosen;
                    const startsLater = mode === "paid" && plan.plan === pendingPlan && pendingPlan !== currentPlan;
                    const name = planName(plan.plan, language);
                    // The plan the page steers to wears Team's ink and accent (Ali, 2026-12-11).
                    const ink = plan.recommended;
                    return (
                        <div
                            key={plan.plan}
                            className={cn(
                                "relative flex flex-col rounded-3xl p-5",
                                ink
                                    ? cn(PLAN_INK, "shadow-lg ring-2 ring-(--nav-accent) dark:ring-offset-2 dark:ring-offset-(--card-bg)")
                                    : "border border-(--card-border) bg-background",
                            )}
                            data-testid={`plan-option-${plan.plan}`}
                            data-look={ink ? "ink" : undefined}
                        >
                            <div className="mb-3 flex items-center justify-between gap-2">
                                <h4 className={cn("text-lg font-bold", ink ? "text-(--ink-contrast)" : "text-foreground")}>{name}</h4>
                                {plan.recommended && (
                                    <span className="inline-flex items-center gap-1 rounded-full bg-(--nav-accent) px-2.5 py-1 text-xs font-bold text-(--nav-accent-fg)">
                                        <Star className="h-3.5 w-3.5" />
                                        {t("plans.recommended")}
                                    </span>
                                )}
                            </div>

                            <p className={cn("text-2xl font-bold tabular-nums", ink ? "text-(--nav-accent)" : "text-foreground")}>
                                <bdi>{t("plans.month", { amount: formatIQD(plan.base_price_iqd) })}</bdi>
                            </p>
                            <p className={cn("mt-1 text-sm font-medium", ink ? "text-(--ink-contrast)" : "text-foreground")}>
                                <bdi>{t("plans.orderFee", { n: formatIqdNumber(plan.order_price_iqd) })}</bdi>
                            </p>
                            <p className={cn("mt-1 inline-flex items-center gap-1.5 text-xs", ink ? PLAN_INK_MUTED : "text-muted-foreground")}>
                                <MessageCircle className="h-3.5 w-3.5" />
                                {t("plans.whatsapp")}
                            </p>

                            {ink && <OwnNumbers />}

                            <ul
                                className={cn(
                                    "my-4 space-y-2 border-t pt-4 text-sm",
                                    ink ? "border-white/10 text-(--ink-contrast) [&_li>span:first-child]:text-(--nav-accent) [&_li.text-muted-foreground]:text-stone-400" : "border-(--card-border) text-foreground",
                                )}
                            >
                                {plan.max_team_members >= 0 && (
                                    <Feature icon={<Users className="h-4 w-4" />}><bdi>{t("plans.people", { count: plan.max_team_members })}</bdi></Feature>
                                )}
                                <PlanHighlights plan={plan} below={selfServe[selfServe.indexOf(plan) - 1]?.plan ?? null} />
                                {plan.max_stores >= 0 && (
                                    <Feature icon={<Store className="h-4 w-4" />}><bdi>{t("plans.stores", { count: plan.max_stores })}</bdi></Feature>
                                )}
                                {plan.pos_branches_included > 0 && (
                                    <Feature icon={<Monitor className="h-4 w-4" />}><bdi>{t("plans.posIncluded", { count: plan.pos_branches_included })}</bdi></Feature>
                                )}
                                {plan.pos_branch_price_iqd !== null && (
                                    <Feature icon={<Monitor className="h-4 w-4" />}>
                                        <bdi>{t("plans.posBranch", { amount: formatIQD(plan.pos_branch_price_iqd) })}</bdi>
                                    </Feature>
                                )}
                                {plan.extra_member_price_iqd !== null && (
                                    <Feature icon={<UserPlus className="h-4 w-4" />}>
                                        <bdi>{t("plans.extraMember", { amount: formatIQD(plan.extra_member_price_iqd) })}</bdi>
                                    </Feature>
                                )}
                            </ul>

                            <div className="mt-auto space-y-3">
                                <p
                                    className={cn("rounded-xl px-3 py-2 text-sm tabular-nums", ink ? cn(PLAN_INK_RAISED, "text-(--ink-contrast)") : "bg-muted/30 text-foreground")}
                                    data-testid={`plan-calc-${plan.plan}`}
                                >
                                    <bdi>{t("plans.calc.total", { amount: formatIQD(monthlyTotal(plan, orders)) })}</bdi>
                                </p>
                                <PlanAction
                                    name={name}
                                    isChosen={isChosen}
                                    startsLater={startsLater}
                                    pendingAt={pendingAt}
                                    mode={mode}
                                    hasPending={mode === "paid" && !!pendingPlan && pendingPlan !== currentPlan}
                                    canChange={canChange}
                                    ink={ink}
                                    onChoose={() => onChoose(plan.plan)}
                                />
                            </div>
                        </div>
                    );
                })}
            </div>

            <p className="mt-3 text-xs text-muted-foreground"><bdi>{t("plans.calc.note")}</bdi></p>
            {!canChange && <p className="mt-1 text-xs text-muted-foreground"><bdi>{t("plans.askOwner")}</bdi></p>}

            {custom && <CustomPlan name={planName(custom.plan, language)} />}
        </section>
    );
}

function PlanHighlights({ plan, below }: { plan: PlanLimitsData; below: string | null }) {
    const { t, language } = useLanguage();
    if (plan.plan === "starter") {
        return (
            <>
                <Feature icon={<Truck className="h-4 w-4" />}>{t("plans.start.orders")}</Feature>
                {plan.max_products >= 0 && (
                    <Feature icon={<Package className="h-4 w-4" />}><bdi>{t("plans.start.products", { count: plan.max_products })}</bdi></Feature>
                )}
                <Feature icon={<ShieldCheck className="h-4 w-4" />}>{t("plans.start.shield")}</Feature>
            </>
        );
    }
    const tools = PLAN_HIGHLIGHTS[plan.plan];
    if (!tools) return null;
    return (
        <>
            {below && (
                <li className="pt-1 text-xs font-semibold text-muted-foreground"><bdi>{t("plans.includes.prev", { plan: planName(below, language) })}</bdi></li>
            )}
            {tools.map((tool) => (
                <Feature key={tool} icon={tool === "claude.mcp" ? <Sparkles className="h-4 w-4" /> : <Plus className="h-4 w-4" />}>
                    {t(`gate.name.${tool}`)}
                </Feature>
            ))}
        </>
    );
}

/**
 * On a paid Start plan, inside the Team card: what Team would have done for
 * this shop in its last 30 days, in its own numbers. Only lines above zero;
 * nothing when none.
 */
function OwnNumbers() {
    const { t } = useLanguage();
    const dir = useTextDir();
    const { data: tenant } = useTenant();
    const onStart = !!tenant && effectivePlan(tenant) === "starter";
    const orders = usePlanGateNumber("whatsapp.auto", onStart);
    const flagged = usePlanGateNumber("shield.report", onStart);
    const lines = [
        orders ? t("gate.whatsapp.auto.own", { count: orders }) : null,
        flagged ? t("gate.shield.report.own", { count: flagged }) : null,
    ].filter((line): line is string => line !== null);
    if (!onStart || lines.length === 0) return null;
    return (
        <div className={cn("mt-4 rounded-2xl px-3.5 py-3", PLAN_INK_RAISED)} data-testid="plan-own-numbers">
            <p dir={dir} className="text-left text-xs font-semibold text-(--nav-accent)">{t("plans.own.title")}</p>
            <ul className="mt-1 space-y-1 text-sm text-(--ink-contrast)">
                {lines.map((line) => (
                    <li key={line} dir={dir} className="text-left">
                        {line}
                    </li>
                ))}
            </ul>
        </div>
    );
}

function Feature({ icon, children }: { icon: React.ReactNode; children: React.ReactNode }) {
    return (
        <li className="flex items-center gap-2">
            <span className="text-muted-foreground">{icon}</span>
            {children}
        </li>
    );
}

function PlanAction({
    name,
    isChosen,
    startsLater,
    pendingAt,
    mode,
    hasPending,
    canChange,
    ink,
    onChoose,
}: {
    name: string;
    isChosen: boolean;
    startsLater: boolean;
    pendingAt: string | null;
    mode: PlanMode;
    hasPending: boolean;
    canChange: boolean;
    /** On Team's ink card: the accent button, and quiet badges in its colours. */
    ink: boolean;
    onChoose: () => void;
}) {
    const { t, language } = useLanguage();
    const badge = cn(
        "flex w-full items-center justify-center gap-2 rounded-xl border py-2.5 text-sm font-semibold",
        ink ? "border-white/15 text-stone-300" : "border-(--card-border) text-muted-foreground",
    );

    if (startsLater) {
        return (
            <p className={badge}>
                <Clock className="h-4 w-4" />
                <bdi>{pendingAt ? t("plans.startsOn", { date: formatBillingDate(pendingAt, language) }) : t("plans.chosen")}</bdi>
            </p>
        );
    }
    // On the plan with a smaller one waiting: the one action is to stay.
    if (isChosen && !(hasPending && canChange)) {
        return (
            <p className={badge}>
                <Check className="h-4 w-4" />
                {t(mode === "paid" ? "plans.current" : "plans.chosen")}
            </p>
        );
    }
    if (!canChange) return null;
    return (
        <button
            type="button"
            onClick={onChoose}
            className={cn(
                "w-full rounded-xl py-2.5 text-sm font-semibold",
                ink ? cn(PLAN_BUTTON_ON_INK, "font-bold") : "bg-foreground text-background transition-opacity hover:opacity-90",
            )}
        >
            <bdi>{t(isChosen ? "plans.keep" : "plans.choose", { plan: name })}</bdi>
        </button>
    );
}

function CustomPlan({ name }: { name: string }) {
    const { t } = useLanguage();
    const openSupport = useSupportStore((s) => s.open);
    return (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-dashed border-(--card-border) p-4" data-testid="plan-option-custom">
            <div className="flex items-center gap-3">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-(--pastel-yellow)">
                    <Handshake className="h-4 w-4 text-amber-700" />
                </div>
                <div>
                    <p className="text-sm font-bold text-foreground">{name}</p>
                    <p className="text-xs text-muted-foreground"><bdi>{t("plans.custom.body")}</bdi></p>
                </div>
            </div>
            <button
                type="button"
                onClick={() => openSupport({ errorCode: "plans.custom.message", errorMessage: t("plans.custom.message") })}
                className="rounded-xl border border-(--card-border) px-4 py-2 text-sm font-semibold text-foreground transition-colors hover:bg-muted/40"
            >
                {t("plans.custom.contact")}
            </button>
        </div>
    );
}
