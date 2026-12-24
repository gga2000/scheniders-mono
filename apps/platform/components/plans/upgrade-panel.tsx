"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { FocusReturnContent } from "@scheniders/ui/focus-return";
import { Lock, X } from "lucide-react";
import { PLAN_ALLOWANCES, type FeaturePlan, type PlanAllowanceKind, type PlanFeature } from "@scheniders/shared/plan-features";
import { planName } from "@scheniders/shared/plans";
import { formatIqdNumber } from "@scheniders/shared";
import { cn } from "@/lib/utils";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { useTenant } from "@/hooks/use-tenant";
import { useFeatureNeeds } from "@/hooks/use-plan-feature";
import { usePlayApp } from "@/hooks/use-play-app";
import { useBillingLock } from "@/hooks/use-billing-lock";
import { usePlanLimitsList } from "@/hooks/use-billing";
import { usePlanGateNumber } from "@/hooks/use-plan-gate-numbers";
import { useProductCap } from "@/hooks/use-product-cap";
import { usePlanAllowance } from "@/hooks/use-plan-allowance";
import { choosePlanHref } from "@/lib/billing/lock-routes";
import { useUpgradeStore, type ShieldUpgradeContext } from "@/store/use-upgrade-store";
import { PlanBadge } from "./plan-badge";
import { ProductCapMeter } from "./product-cap-meter";
import {
    PLAN_BUTTON,
    PLAN_BUTTON_ON_INK,
    PLAN_BUTTON_SOFT,
    PLAN_HIGHLIGHTS,
    PLAN_INK,
    PLAN_INK_MUTED,
    PLAN_INK_RAISED,
} from "./plan-look";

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

/** The monthly allowances by the switch their moment opens: the panel shows the month's count. */
const ALLOWANCE_OF = new Map<PlanFeature, PlanAllowanceKind>(
    (Object.entries(PLAN_ALLOWANCES) as [PlanAllowanceKind, PlanFeature][]).map(([kind, feature]) => [feature, kind]),
);

/** The tools whose moment shows a number of the shop's own (hooks/use-plan-gate-numbers.ts). */
const HERO: ReadonlySet<PlanFeature> = new Set(["shield.report", "whatsapp.auto", "carts.recovery"]);

/** How many other tools of the plan the panel names under «وياها تنفتح». */
const ALSO_OPENS = 3;

/**
 * The upgrade moment of a locked tool or a reached limit (Ali, 2026-12-10,
 * "as drawn"; look 2026-12-11, "ink and neon and A"): a side panel in the
 * sidebar's ink and accent, where the tool lives, never a wall. It shows the
 * shop's own number when it has one, what the tool does, what else the plan
 * opens, the price with its per-order fee, one button that starts the
 * upgrade, and a clear «مو هسه». Google Play's copy of the app sells nothing:
 * there it is a lock and the tool's name only.
 * Mounted once in the root layout; opened with useUpgradeStore().show().
 */
export function UpgradePanelHost() {
    const feature = useUpgradeStore((s) => s.feature);
    const shield = useUpgradeStore((s) => s.shield);
    const hide = useUpgradeStore((s) => s.hide);
    return (
        <DialogPrimitive.Root open={feature !== null} onOpenChange={(open) => !open && hide()}>
            <DialogPrimitive.Portal>
                <DialogPrimitive.Overlay
                    className="fixed inset-0 bg-black/30 data-[state=open]:animate-fade-in"
                    style={{ zIndex: "var(--z-header-overlay)" }}
                />
                <FocusReturnContent
                    aria-describedby={undefined}
                    data-testid="upgrade-panel"
                    className={cn(
                        "fixed right-3 top-3 flex max-h-[calc(100dvh-24px)] w-[min(440px,calc(100vw-24px))] flex-col overflow-y-auto rounded-3xl shadow-2xl outline-none dark:ring-1 dark:ring-white/10",
                        PLAN_INK,
                    )}
                    style={{ zIndex: "var(--z-header-overlay)" }}
                >
                    {feature && <UpgradePanelBody feature={feature} shield={shield} onClose={hide} />}
                </FocusReturnContent>
            </DialogPrimitive.Portal>
        </DialogPrimitive.Root>
    );
}

function UpgradePanelBody({ feature, shield, onClose }: { feature: PlanFeature; shield: ShieldUpgradeContext | null; onClose: () => void }) {
    const { t, language } = useLanguage();
    const dir = useTextDir();
    const playApp = usePlayApp();
    const needs = useFeatureNeeds(feature);
    const toolName = t(`gate.name.${feature}`);
    const allowance = ALLOWANCE_OF.get(feature);

    if (playApp) {
        return (
            <div className="flex flex-1 flex-col gap-4 p-6">
                <PanelClose onClose={onClose} />
                <span className={cn("flex h-11 w-11 items-center justify-center rounded-2xl", PLAN_INK_RAISED)}>
                    <Lock className="h-5 w-5" aria-hidden="true" />
                </span>
                <DialogPrimitive.Title dir={dir} className="text-left text-lg font-bold">
                    {toolName}
                </DialogPrimitive.Title>
                <p dir={dir} className={cn("text-left text-sm", PLAN_INK_MUTED)}>{t("gate.play.body")}</p>
                <button type="button" onClick={onClose} className={cn("mt-auto rounded-2xl py-3 text-sm font-semibold", PLAN_INK_RAISED)}>
                    {t("gate.close")}
                </button>
            </div>
        );
    }

    const worded = WORDED.has(feature);
    return (
        <div className="flex flex-1 flex-col gap-4 p-5">
            <div className="flex items-center justify-between gap-3">
                <PlanBadge plan={needs} onInk />
                <PanelClose onClose={onClose} />
            </div>
            {feature === "products.unlimited" ? (
                <ProductCapContent />
            ) : (
                <>
                    <DialogPrimitive.Title dir={dir} className="text-left text-[22px] font-bold leading-snug">
                        {worded ? t(`gate.${feature}.title`) : t("gate.generic.title", { tool: toolName, plan: planName(needs, language) })}
                    </DialogPrimitive.Title>
                    {feature === "shield.report" ? (
                        <>
                            {shield && <ShieldScore shield={shield} />}
                            <LockedReasons />
                        </>
                    ) : (
                        <p dir={dir} className={cn("text-left text-sm leading-relaxed", PLAN_INK_MUTED)}>
                            {worded ? t(`gate.${feature}.body`) : t("gate.generic.body")}
                        </p>
                    )}
                    {HERO.has(feature) && <OwnNumber feature={feature} />}
                    {allowance && <MonthCount kind={allowance} />}
                </>
            )}
            <AlsoOpens needs={needs} feature={feature} />
            <UpgradeActions needs={needs} feature={feature} onClose={onClose} tone="ink" />
        </div>
    );
}

function PanelClose({ onClose }: { onClose: () => void }) {
    const { t } = useLanguage();
    return (
        <button
            type="button"
            onClick={onClose}
            aria-label={t("gate.close")}
            className={cn("ms-auto inline-flex h-9 w-9 items-center justify-center rounded-full transition-colors hover:bg-white/15", PLAN_INK_RAISED)}
        >
            <X className="h-4 w-4" aria-hidden="true" />
        </button>
    );
}

/** The Shield bands on the 0-100 Trust scale (lib/shield/trust.ts trustBand), as the report draws them. */
const ZONES = [
    { band: "red", width: 50, fill: "bg-[#F4C7CF]" },
    { band: "yellow", width: 30, fill: "bg-[#FBE38E]" },
    { band: "green", width: 20, fill: "bg-[#B8E8E0]" },
] as const;

/** What Start already gives: the customer's score and colour, on the report's scale. */
function ShieldScore({ shield }: { shield: ShieldUpgradeContext }) {
    const { t } = useLanguage();
    const dir = useTextDir();
    return (
        <div className={cn("rounded-2xl px-4 py-4", PLAN_INK_RAISED)} data-testid="upgrade-shield-score">
            <div className="flex items-end gap-3">
                <p className="text-[52px] font-bold leading-none tracking-tight tabular-nums">
                    {shield.score}
                    <span className={cn("text-lg", PLAN_INK_MUTED)}>/100</span>
                </p>
                <div className="min-w-0 pb-1">
                    <p dir={dir} className="text-left text-base font-bold">
                        {shield.isNew ? t("shield.band.new") : t(`shield.band.${shield.band}`)}
                    </p>
                    <p dir={dir} className={cn("text-left text-xs", PLAN_INK_MUTED)}>{t("gate.shield.report.yourPlan")}</p>
                </div>
            </div>
            <div className="relative mt-4" dir="ltr" aria-hidden="true">
                <div className="flex h-1.5 gap-1">
                    {ZONES.map((z) => (
                        <span key={z.band} className={cn("h-full rounded-full", z.fill)} style={{ width: `${z.width}%` }} />
                    ))}
                </div>
                <span
                    className="absolute -top-1 -ml-2 block h-3.5 w-3.5 rounded-full border-2 border-white bg-(--ink)"
                    style={{ left: `${Math.min(100, Math.max(0, shield.score))}%` }}
                />
            </div>
            <div className={cn("mt-2 flex text-[11px]", PLAN_INK_MUTED)} dir="ltr">
                {ZONES.map((z) => (
                    <span key={z.band} dir={dir} className={cn("text-left", z.band === "green" && "text-right")} style={{ width: `${z.width}%` }}>
                        {t(`shield.band.${z.band}`)}
                    </span>
                ))}
            </div>
        </div>
    );
}

/** The report's reasons, named but locked: no sample of them, so nothing reads as this customer's. */
function LockedReasons() {
    const { t } = useLanguage();
    const dir = useTextDir();
    return (
        <div className="flex items-center gap-3 rounded-2xl border border-dashed border-white/25 px-4 py-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-(--nav-accent) text-(--nav-accent-fg)">
                <Lock className="h-4 w-4" aria-hidden="true" />
            </span>
            <div className="min-w-0">
                <p dir={dir} className="text-left text-sm font-bold">{t("gate.shield.report.locked")}</p>
                <p dir={dir} className={cn("text-left text-xs leading-relaxed", PLAN_INK_MUTED)}>{t("gate.shield.report.lockedBody")}</p>
            </div>
        </div>
    );
}

/** The shop's own number, big in the accent like Home's cards, only when there is one above zero. */
function OwnNumber({ feature }: { feature: PlanFeature }) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const count = usePlanGateNumber(feature, true);
    if (!count) return null;
    return (
        <div data-testid="upgrade-own-number">
            <p dir={dir} className={cn("text-left text-xs font-semibold", PLAN_INK_MUTED)}>{t(`gate.${feature}.heroTitle`)}</p>
            <p className="mt-1 text-[44px] font-bold leading-none tracking-tight tabular-nums text-(--nav-accent)">{count.toLocaleString("en-US")}</p>
            <p className={cn("mt-2 flex items-center gap-2 text-[13px]", PLAN_INK_MUTED)}>
                <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-(--nav-accent)" aria-hidden="true" />
                <span dir={dir} className="text-left">{t(`gate.${feature}.heroNote`)}</span>
            </p>
        </div>
    );
}

/** A monthly allowance's count, like the product cap: the month used against Start's number. */
function MonthCount({ kind }: { kind: PlanAllowanceKind }) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const month = usePlanAllowance(kind);
    if (!month) return null;
    return (
        <div className={cn("rounded-2xl px-4 py-4", PLAN_INK_RAISED)} data-testid="upgrade-month-count">
            <p className="text-[44px] font-bold leading-none tracking-tight tabular-nums text-(--nav-accent)">
                {month.used}
                <span className={cn("text-lg", PLAN_INK_MUTED)}>/{month.limit}</span>
            </p>
            <p dir={dir} className={cn("mt-1 text-left text-xs", PLAN_INK_MUTED)}>{t(`gate.${PLAN_ALLOWANCES[kind]}.unit`)}</p>
            <ProductCapMeter used={month.used} limit={month.limit} tone="ink" className="mt-4" />
        </div>
    );
}

/** A few other tools the same plan opens, and its people. */
function AlsoOpens({ needs, feature }: { needs: FeaturePlan; feature: PlanFeature }) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const { data: plans } = usePlanLimitsList();
    const tools = (PLAN_HIGHLIGHTS[needs] ?? []).filter((tool) => tool !== feature).slice(0, ALSO_OPENS);
    const people = plans?.find((p) => p.plan === needs)?.max_team_members ?? null;
    if (tools.length === 0 && people === null) return null;
    return (
        <div>
            <p dir={dir} className={cn("text-left text-xs font-semibold", PLAN_INK_MUTED)}>{t("gate.alsoOpens")}</p>
            <ul className="mt-2 flex flex-wrap gap-1.5">
                {tools.map((tool) => (
                    <li key={tool} dir={dir} className={cn("rounded-full px-2.5 py-1 text-xs font-semibold", PLAN_INK_RAISED)}>
                        {t(`gate.name.${tool}`)}
                    </li>
                ))}
                {people !== null && people > 0 && (
                    <li dir={dir} className={cn("rounded-full px-2.5 py-1 text-xs font-semibold", PLAN_INK_RAISED)}>
                        {t("plans.people", { count: people })}
                    </li>
                )}
            </ul>
        </div>
    );
}

/** The 50-product limit: the shop's count, the meter, what stays, and the two ways on. */
function ProductCapContent() {
    const { t } = useLanguage();
    const dir = useTextDir();
    const cap = useProductCap();
    // Opened from the meter (80% and up) it counts what is left; from a refused save, the cap is reached.
    const near = cap !== null && cap.used < cap.limit;
    return (
        <>
            <DialogPrimitive.Title dir={dir} className="text-left text-[22px] font-bold leading-snug">
                {near ? t("gate.products.nearTitle", { count: cap.limit - cap.used }) : t("gate.products.title", { limit: cap?.limit ?? 50 })}
            </DialogPrimitive.Title>
            {cap && (
                <div className={cn("rounded-2xl px-4 py-4", PLAN_INK_RAISED)}>
                    <p className="text-[44px] font-bold leading-none tracking-tight tabular-nums text-(--nav-accent)">
                        {cap.used}
                        <span className={cn("text-lg", PLAN_INK_MUTED)}>/{cap.limit}</span>
                    </p>
                    <ProductCapMeter used={cap.used} limit={cap.limit} tone="ink" className="mt-4" />
                </div>
            )}
            <p dir={dir} className={cn("text-left text-sm leading-relaxed", PLAN_INK_MUTED)}>
                {near ? t("gate.products.nearBody", { limit: cap.limit }) : t("gate.products.body")}
            </p>
        </>
    );
}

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
