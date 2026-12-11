"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { Lock, X } from "lucide-react";
import { featurePlan, type FeaturePlan, type PlanFeature } from "@scheniders/shared/plan-features";
import { planName } from "@scheniders/shared/plans";
import { cn, formatIQD } from "@/lib/utils";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { useTenant } from "@/hooks/use-tenant";
import { usePlayApp } from "@/hooks/use-play-app";
import { useBillingLock } from "@/hooks/use-billing-lock";
import { usePlanLimitsList } from "@/hooks/use-billing";
import { usePlanGateNumber } from "@/hooks/use-plan-gate-numbers";
import { useProductCap } from "@/hooks/use-product-cap";
import { choosePlanHref } from "@/lib/billing/lock-routes";
import { useUpgradeStore } from "@/store/use-upgrade-store";
import { PlanBadge } from "./plan-badge";
import { ProductCapMeter } from "./product-cap-meter";

/** The tools whose moment has its own words; the others use the generic lines with the tool's name. */
const WORDED: ReadonlySet<PlanFeature> = new Set(["shield.report", "whatsapp.auto", "ads.meta"]);

/**
 * The upgrade moment of a locked tool or a reached limit (Ali, 2026-12-10,
 * "as drawn"): a side panel where the tool lives, never a wall. It shows the
 * shop's own number when it has one, what the tool does, the price, one
 * button that starts the upgrade, and a clear «مو هسه». Google Play's copy of
 * the app sells nothing: there it is a lock and the tool's name only.
 * Mounted once in the root layout; opened with useUpgradeStore().show().
 */
export function UpgradePanelHost() {
    const feature = useUpgradeStore((s) => s.feature);
    const hide = useUpgradeStore((s) => s.hide);
    return (
        <DialogPrimitive.Root open={feature !== null} onOpenChange={(open) => !open && hide()}>
            <DialogPrimitive.Portal>
                <DialogPrimitive.Overlay
                    className="fixed inset-0 bg-black/30 data-[state=open]:animate-fade-in"
                    style={{ zIndex: "var(--z-header-overlay)" }}
                />
                <DialogPrimitive.Content
                    aria-describedby={undefined}
                    data-testid="upgrade-panel"
                    className="fixed inset-y-0 right-0 flex w-[min(440px,100vw)] flex-col overflow-y-auto border-l border-(--card-border) bg-(--card-bg) shadow-2xl outline-none"
                    style={{ zIndex: "var(--z-header-overlay)" }}
                >
                    {feature && <UpgradePanelBody feature={feature} onClose={hide} />}
                </DialogPrimitive.Content>
            </DialogPrimitive.Portal>
        </DialogPrimitive.Root>
    );
}

function UpgradePanelBody({ feature, onClose }: { feature: PlanFeature; onClose: () => void }) {
    const { t, language } = useLanguage();
    const dir = useTextDir();
    const playApp = usePlayApp();
    const needs = featurePlan(feature);
    const toolName = t(`gate.name.${feature}`);

    if (playApp) {
        return (
            <div className="flex flex-1 flex-col gap-4 p-6">
                <PanelClose onClose={onClose} />
                <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-muted/50">
                    <Lock className="h-5 w-5 text-muted-foreground" aria-hidden="true" />
                </span>
                <DialogPrimitive.Title dir={dir} className="text-left text-lg font-bold text-foreground">
                    {toolName}
                </DialogPrimitive.Title>
                <p dir={dir} className="text-left text-sm text-muted-foreground">{t("gate.play.body")}</p>
                <button
                    type="button"
                    onClick={onClose}
                    className="mt-auto rounded-xl border border-(--card-border) py-2.5 text-sm font-semibold text-foreground hover:bg-muted/40"
                >
                    {t("gate.close")}
                </button>
            </div>
        );
    }

    const worded = WORDED.has(feature);
    return (
        <div className="flex flex-1 flex-col gap-4 p-6">
            <div className="flex items-center justify-between gap-3">
                <PlanBadge plan={needs} />
                <PanelClose onClose={onClose} />
            </div>
            {feature === "products.unlimited" ? (
                <ProductCapContent />
            ) : (
                <>
                    <DialogPrimitive.Title dir={dir} className="text-left text-xl font-bold leading-snug text-foreground">
                        {worded ? t(`gate.${feature}.title`) : t("gate.generic.title", { tool: toolName, plan: planName(needs, language) })}
                    </DialogPrimitive.Title>
                    <OwnNumber feature={feature} />
                    {feature === "shield.report" && (
                        <p
                            dir={dir}
                            aria-hidden="true"
                            className="select-none rounded-xl border border-(--card-border) px-3 py-2 text-left text-sm text-foreground opacity-60 blur-[2.5px]"
                        >
                            {t("gate.shield.report.preview")}
                        </p>
                    )}
                    <p dir={dir} className="text-left text-sm leading-relaxed text-muted-foreground">
                        {worded ? t(`gate.${feature}.body`) : t("gate.generic.body")}
                    </p>
                </>
            )}
            <UpgradeActions needs={needs} feature={feature} onClose={onClose} />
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
            className="ms-auto inline-flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted/50 hover:text-foreground"
        >
            <X className="h-4 w-4" aria-hidden="true" />
        </button>
    );
}

/** The shop's own number, in an amber dashed box, only when there is one above zero. */
function OwnNumber({ feature }: { feature: PlanFeature }) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const count = usePlanGateNumber(feature, true);
    if (!count) return null;
    return (
        <p
            dir={dir}
            data-testid="upgrade-own-number"
            className="rounded-xl border border-dashed border-amber-400 bg-amber-50/60 px-3 py-2.5 text-left text-sm font-medium text-foreground dark:border-amber-600 dark:bg-amber-950/20"
        >
            {t(`gate.${feature}.own`, { count })}
        </p>
    );
}

/** The 50-product limit: the meter, what stays, and the two ways on. */
function ProductCapContent() {
    const { t } = useLanguage();
    const dir = useTextDir();
    const cap = useProductCap();
    // Opened from the meter (80% and up) it counts what is left; from a refused save, the cap is reached.
    const near = cap !== null && cap.used < cap.limit;
    return (
        <>
            <DialogPrimitive.Title dir={dir} className="text-left text-xl font-bold leading-snug text-foreground">
                {near ? t("gate.products.nearTitle", { count: cap.limit - cap.used }) : t("gate.products.title", { limit: cap?.limit ?? 50 })}
            </DialogPrimitive.Title>
            {cap && <ProductCapMeter used={cap.used} limit={cap.limit} />}
            <p dir={dir} className="text-left text-sm leading-relaxed text-muted-foreground">
                {near ? t("gate.products.nearBody", { limit: cap.limit }) : t("gate.products.body")}
            </p>
        </>
    );
}

/**
 * The price, and the button that starts the upgrade (or who may start it).
 * In the panel it also has «مو هسه»; inline on a page (no `onClose`) it has not.
 */
export function UpgradeActions({ needs, feature, onClose }: { needs: FeaturePlan; feature: PlanFeature; onClose?: () => void }) {
    const { t, language } = useLanguage();
    const dir = useTextDir();
    const router = useRouter();
    const { data: tenant } = useTenant();
    const { data: lock } = useBillingLock();
    const { data: plans } = usePlanLimitsList();
    const price = plans?.find((p) => p.plan === needs)?.base_price_iqd ?? null;
    // Before a payment (the trial, a lock) choosing a plan picks what the next
    // payment buys; in a paid month an upgrade starts at once (change_plan).
    const picks = tenant?.status === "trial" || !!lock?.locked;
    const canChange = lock?.can_pay ?? false;
    const cap = useProductCap();
    const capReached = cap === null || cap.used >= cap.limit;

    return (
        <div className={cn("space-y-3 border-t border-(--card-border) pt-4", onClose && "mt-auto")}>
            {price !== null && (
                <p dir={dir} className="text-left text-sm text-muted-foreground" data-testid="upgrade-price">
                    {t(picks ? "gate.price.pick" : "gate.price.paid", { plan: planName(needs, language), amount: formatIQD(price) })}
                </p>
            )}
            {!canChange && <p dir={dir} className="text-left text-sm text-muted-foreground">{t("gate.askOwner")}</p>}
            <div className="flex flex-wrap items-center justify-end gap-2">
                {!onClose ? null : feature === "products.unlimited" && capReached ? (
                    <Link
                        href="/products"
                        onClick={onClose}
                        className="rounded-xl border border-(--card-border) px-4 py-2.5 text-sm font-semibold text-foreground hover:bg-muted/40"
                    >
                        {t("gate.products.archive")}
                    </Link>
                ) : (
                    <button
                        type="button"
                        onClick={onClose}
                        className="rounded-xl border border-(--card-border) px-4 py-2.5 text-sm font-semibold text-muted-foreground hover:bg-muted/40 hover:text-foreground"
                    >
                        {t("gate.notNow")}
                    </button>
                )}
                {canChange && (
                    <button
                        type="button"
                        data-testid="upgrade-move"
                        onClick={() => {
                            onClose?.();
                            router.push(choosePlanHref(needs));
                        }}
                        className={cn(
                            "rounded-xl px-5 py-2.5 text-sm font-bold text-white transition-opacity hover:opacity-90",
                            needs === "growth" ? "bg-emerald-700" : "bg-purple-700",
                        )}
                    >
                        {t(`gate.move.${needs}`)}
                    </button>
                )}
            </div>
        </div>
    );
}
