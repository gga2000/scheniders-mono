"use client";

import type { PlanFeature } from "@scheniders/shared/plan-features";
import { useFeatureNeeds } from "@/hooks/use-plan-feature";
import { planName } from "@scheniders/shared/plans";
import { cn } from "@/lib/utils";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { usePlayApp } from "@/hooks/use-play-app";
import { PlanBadge } from "./plan-badge";
import { UpgradeActions, WORDED } from "./upgrade-actions";
import { PLAN_INK, PLAN_INK_MUTED } from "./plan-look";

/**
 * A locked tool where its page would be (Ali, 2026-12-10), in the ink and
 * accent of the paid plans (2026-12-11): what the tool does, in the shop's
 * words, the plan that opens it and the button that starts the upgrade.
 * Google Play's copy: the lock and the tool's name only.
 */
export function PlanLockedCard({
    feature,
    title,
    body,
}: {
    feature: PlanFeature;
    /** The screen's own words when one plan switch covers several screens. */
    title?: string;
    body?: string;
}) {
    const { t, language } = useLanguage();
    const dir = useTextDir();
    const playApp = usePlayApp();
    const needs = useFeatureNeeds(feature);
    const worded = WORDED.has(feature);
    return (
        <section
            data-testid={`plan-locked-${feature}`}
            className={cn("mx-auto max-w-xl space-y-4 rounded-3xl p-6 shadow-lg dark:ring-1 dark:ring-white/10", PLAN_INK)}
        >
            <PlanBadge plan={needs} onInk />
            {playApp ? (
                <>
                    <h2 dir={dir} className="text-left text-lg font-bold">{t(`gate.name.${feature}`)}</h2>
                    <p dir={dir} className={cn("text-left text-sm", PLAN_INK_MUTED)}>{t("gate.play.body")}</p>
                </>
            ) : (
                <>
                    <h2 dir={dir} className="text-left text-[22px] font-bold leading-snug">
                        {title ?? (worded ? t(`gate.${feature}.title`) : t("gate.generic.title", { tool: t(`gate.name.${feature}`), plan: planName(needs, language) }))}
                    </h2>
                    <p dir={dir} className={cn("text-left text-sm leading-relaxed", PLAN_INK_MUTED)}>
                        {body ?? (worded ? t(`gate.${feature}.body`) : t("gate.generic.body"))}
                    </p>
                    <UpgradeActions needs={needs} feature={feature} tone="ink" />
                </>
            )}
        </section>
    );
}
