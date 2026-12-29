"use client";

import { useState } from "react";
import { XCircle, PackageX, Truck, Undo2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { useOrderReasons, useReasonUsage } from "@/hooks/use-order-reasons";
import { ReasonListEditor } from "@/components/orders/reason-list-editor";
import { PlanGate } from "@/components/plans/plan-gate";
import { useLanguage } from "@/hooks/use-language";
import { usePlanFeature } from "@/hooks/use-plan-feature";
import type { ReasonKind } from "@/lib/order-reasons";

/**
 * Settings panel for managing cancel reasons (before shipping), reject
 * reasons (after shipping / at delivery) and refund reasons (after the
 * customer has the order). One tab and one editor each.
 * Each reason can carry an emoji + color and tracks its own usage count so
 * the picker can surface the most-used reason first.
 */

const TABS: { kind: ReasonKind; labelKey: string; stageKey: string; accent: "rose" | "orange"; icon: typeof XCircle }[] = [
    { kind: "cancel", labelKey: "settings.reasons.cancel", stageKey: "settings.reasons.beforeShipping", accent: "rose", icon: XCircle },
    { kind: "reject", labelKey: "settings.reasons.reject", stageKey: "settings.reasons.afterShipping", accent: "orange", icon: PackageX },
    { kind: "refund", labelKey: "settings.reasons.refund", stageKey: "settings.reasons.afterDelivery", accent: "rose", icon: Undo2 },
];

export function OrderReasonsManager() {
    const { t } = useLanguage();
    const [active, setActive] = useState<ReasonKind>("cancel");

    return (
        <div className="space-y-4">
            <div className="flex items-center gap-1 p-1 rounded-xl bg-[var(--background)] border border-[var(--card-border)]">
                {TABS.map((tab) => {
                    const isActive = active === tab.kind;
                    const Icon = tab.icon;
                    return (
                        <button
                            key={tab.kind}
                            onClick={() => setActive(tab.kind)}
                            className={cn(
                                "flex-1 flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-sm font-medium transition-all max-md:min-w-0 max-md:flex-col max-md:gap-1 max-md:px-1 max-md:text-[13px]",
                                isActive
                                    ? tab.accent === "orange"
                                        ? "bg-orange-500 text-white shadow-sm"
                                        : "bg-rose-500 text-white shadow-sm max-md:bg-[#d91f36]"
                                    : "text-muted hover:text-foreground",
                            )}
                        >
                            <Icon className="w-4 h-4 max-md:hidden" />
                            {t(tab.labelKey)}
                            <span
                                className={cn(
                                    "inline-flex items-center gap-0.5 whitespace-nowrap text-[10px] font-semibold px-1.5 py-0.5 rounded-full max-md:text-[11px]",
                                    isActive ? "bg-white/20 text-white" : "bg-[var(--card-bg)] text-muted",
                                )}
                            >
                                <Truck className="w-2.5 h-2.5 max-md:hidden" />
                                {t(tab.stageKey)}
                            </span>
                        </button>
                    );
                })}
            </div>

            {TABS.map((tab) =>
                active === tab.kind ? (
                    <ReasonsTabPanel key={tab.kind} kind={tab.kind} accent={tab.accent} />
                ) : null,
            )}
        </div>
    );
}

function ReasonsTabPanel({ kind, accent }: { kind: ReasonKind; accent: "rose" | "orange" }) {
    const { t } = useLanguage();
    const { reasons, isFallback, isLoading } = useOrderReasons(kind);
    // Editing the reasons and their counts is Team's (orders.pro, round 8);
    // the reasons the shop already set keep showing in the dialogs.
    const pro = usePlanFeature("orders.pro").allowed;
    const { usage } = useReasonUsage(kind, { enabled: pro });

    if (isLoading) {
        return <div className="text-sm text-muted py-6 text-center">{t("common.loading")}</div>;
    }

    return (
        <div className="space-y-3">
            <p className="text-xs text-muted leading-relaxed">
                <bdi>{t("settings.reasons.howTo")}</bdi>
            </p>
            <PlanGate feature="orders.pro" variant="row">
                <ReasonListEditor
                    kind={kind}
                    reasons={reasons}
                    accent={accent}
                    usage={usage}
                    isFallback={isFallback}
                />
            </PlanGate>
        </div>
    );
}
