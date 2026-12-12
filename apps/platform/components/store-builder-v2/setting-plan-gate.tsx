"use client";

// =====================================================================
// SettingPlanGate — a settings screen behind the shop's plan
// =====================================================================
// Open plan: the screen. Locked and unused: the screen's own header and
// the locked card in place of its body. Locked but already running on the
// store (a shop that moved down a plan): the screen stays, under one ink
// line that says it stays live and can be switched off here.
// =====================================================================

import { useMemo, type ReactNode } from "react";
import type { PlanFeature } from "@scheniders/shared/plan-features";
import type { StoreConfigV2, VariantCondition } from "@scheniders/shared";
import { useUpgradeStore } from "@/store/use-upgrade-store";
import { usePlanFeature } from "@/hooks/use-plan-feature";
import { useLanguage } from "@/hooks/use-language";
import { PlanLockedCard } from "@/components/plans/plan-locked-card";
import { PlanLockedRow } from "@/components/plans/plan-gate";
import { ScreenHeader } from "./screen-header";
import type { SettingsSectionId } from "./page-tree";
import { SETTING_PLAN_FEATURE, settingInUse, variantKindFeature } from "./setting-plan";

/** Screens whose locked card has its own words: version history shares
 *  Team's design switch, but its merchant came to go back, not to restyle. */
const SCREEN_WORDED: ReadonlySet<SettingsSectionId> = new Set(["versions"]);

export function SettingPlanGate({
    setting,
    config,
    onClose,
    children,
}: {
    setting: SettingsSectionId;
    config: StoreConfigV2;
    onClose: () => void;
    children: ReactNode;
}): React.ReactElement {
    const feature = SETTING_PLAN_FEATURE[setting];
    if (!feature) return <>{children}</>;
    return (
        <GatedSetting setting={setting} feature={feature} inUse={settingInUse(setting, config)} onClose={onClose}>
            {children}
        </GatedSetting>
    );
}

function GatedSetting({
    setting,
    feature,
    inUse,
    onClose,
    children,
}: {
    setting: SettingsSectionId;
    feature: PlanFeature;
    inUse: boolean;
    onClose: () => void;
    children: ReactNode;
}): React.ReactElement {
    const { t } = useLanguage();
    const { allowed } = usePlanFeature(feature);
    if (allowed) return <>{children}</>;
    if (inUse) {
        return (
            <div data-testid={`setting-frozen-${setting}`} className="flex h-full w-full flex-col">
                <div className="shrink-0 border-b border-(--card-border) bg-(--card-bg) px-5 py-3">
                    <PlanLockedRow feature={feature} body={t("gate.row.frozen")} className="max-w-3xl" />
                </div>
                <div className="min-h-0 flex-1">{children}</div>
            </div>
        );
    }
    return (
        <div data-testid={`setting-locked-${setting}`} className="flex h-full w-full flex-col bg-background">
            <ScreenHeader setting={setting} onBack={onClose} backTestId={`${setting}-close`} />
            <div className="flex-1 overflow-y-auto p-5">
                <div className="max-w-3xl">
                    {SCREEN_WORDED.has(setting) ? (
                        <PlanLockedCard
                            feature={feature}
                            title={t(`gate.screen.${setting}.title`)}
                            body={t(`gate.screen.${setting}.body`)}
                        />
                    ) : (
                        <PlanLockedCard feature={feature} />
                    )}
                </div>
            </div>
        </div>
    );
}

/**
 * Whether the shop's plan lets it add a section version or visibility rule
 * of a kind, and the upgrade moment to open when it does not. Removing one
 * is never asked here: that stays open on every plan.
 */
export function useVariantKindGate(): {
    allowed: (kind: VariantCondition["kind"]) => boolean;
    upgrade: (kind: VariantCondition["kind"]) => void;
} {
    const languages = usePlanFeature("store.languages").allowed;
    const design = usePlanFeature("store.design").allowed;
    const versions = usePlanFeature("store.versions").allowed;
    const show = useUpgradeStore((s) => s.show);
    return useMemo(() => {
        const opens = (feature: PlanFeature): boolean =>
            feature === "store.languages" ? languages : feature === "store.design" ? design : versions;
        return {
            allowed: (kind: VariantCondition["kind"]) => opens(variantKindFeature(kind)),
            upgrade: (kind: VariantCondition["kind"]) => show(variantKindFeature(kind)),
        };
    }, [languages, design, versions, show]);
}
