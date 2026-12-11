"use client";

import { featurePlan, type PlanFeature } from "@scheniders/shared/plan-features";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { usePlayApp } from "@/hooks/use-play-app";
import { PlanBadge } from "./plan-badge";
import { UpgradeActions } from "./upgrade-panel";

/**
 * A locked tool where its page would be (Ali, 2026-12-10): what the tool
 * does, in the shop's words, the plan that opens it and the button that
 * starts the upgrade. Google Play's copy: the lock and the tool's name only.
 */
export function PlanLockedCard({ feature }: { feature: PlanFeature }) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const playApp = usePlayApp();
    const needs = featurePlan(feature);
    return (
        <section
            data-testid={`plan-locked-${feature}`}
            className="mx-auto max-w-xl space-y-4 rounded-3xl border border-(--card-border) bg-(--card-bg) p-6 shadow-sm"
        >
            <PlanBadge plan={needs} />
            {playApp ? (
                <>
                    <h2 dir={dir} className="text-left text-lg font-bold text-foreground">{t(`gate.name.${feature}`)}</h2>
                    <p dir={dir} className="text-left text-sm text-muted-foreground">{t("gate.play.body")}</p>
                </>
            ) : (
                <>
                    <h2 dir={dir} className="text-left text-xl font-bold leading-snug text-foreground">{t(`gate.${feature}.title`)}</h2>
                    <p dir={dir} className="text-left text-sm leading-relaxed text-muted-foreground">{t(`gate.${feature}.body`)}</p>
                    <UpgradeActions needs={needs} feature={feature} />
                </>
            )}
        </section>
    );
}
