"use client";

import Link from "next/link";
import { Clock, MessageCircle, ShieldAlert, Users } from "lucide-react";
import type { TrialReportFacts } from "@scheniders/shared/trial-report";
import { cn } from "@/lib/utils";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { useTeamSize } from "@/hooks/use-team-size";
import { trialCalendarDaysLeft } from "@/components/settings/billing/billing-format";
import { BILLING_SETTINGS_PATH, choosePlanHref } from "@/lib/billing/lock-routes";
import { PLAN_BUTTON, PLAN_BUTTON_SOFT } from "@/components/plans/plan-look";

const DAY_MS = 86_400_000;

/**
 * The trial's days left until it ends (calendar days, as every trial line counts them) and its whole
 * length (the days so far to the hundredth plus those left), from now; null
 * when the end is not known.
 */
export function trialClock(facts: Pick<TrialReportFacts, "trial_ends_at" | "elapsed_days">, now: number = Date.now()): { left: number; total: number } | null {
    if (!facts.trial_ends_at) return null;
    const end = Date.parse(facts.trial_ends_at);
    if (Number.isNaN(end)) return null;
    const remaining = Math.max(0, (end - now) / DAY_MS);
    return { left: Math.max(0, trialCalendarDaysLeft(facts.trial_ends_at, now) ?? 0), total: Math.round(facts.elapsed_days + remaining) };
}

/**
 * The trial card's day-5 block (Ali, 2026-12-10, "as drawn"; look
 * 2026-12-11, Home's yellow card): the trial's day out of its length and the
 * days left, what the Team tools did for this shop in its own numbers, which
 * stop if it picks Start, then «كمّل على الفريق» in Team's ink and accent and
 * «شوف الباقات». A line that is 0 is not shown.
 */
export function TrialStops({ facts }: { facts: TrialReportFacts }) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const people = useTeamSize();
    const clock = trialClock(facts);
    const lines = [
        facts.whatsapp_utility > 0 && { key: "bot", icon: MessageCircle, text: t("gate.trial.bot", { count: facts.whatsapp_utility }), tag: t("gate.trial.stopTag") },
        facts.shield_flagged > 0 && { key: "shield", icon: ShieldAlert, text: t("gate.trial.shield", { count: facts.shield_flagged }), tag: t("gate.trial.reasonsTag") },
        people !== null && people > 1 && { key: "team", icon: Users, text: t("gate.trial.team", { count: people }), tag: null },
    ].filter((line) => line !== false);

    return (
        <div className="pastel-card pastel-card-yellow relative overflow-hidden p-5" data-testid="trial-stops">
            <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                    <span dir={dir} className="inline-flex items-center gap-1.5 rounded-full bg-amber-600/20 px-2.5 py-0.5 text-xs font-bold text-amber-800">
                        <Clock className="h-3 w-3" aria-hidden="true" />
                        {t("gate.trial.chip")}
                    </span>
                    <p className="mt-2 text-5xl font-bold tracking-tight tabular-nums text-amber-950">
                        {facts.days}
                        {clock && <span className="text-xl text-amber-800/70">/{clock.total}</span>}
                    </p>
                </div>
                {clock && (
                    <div className="min-w-0 pb-1">
                        <p dir={dir} className="text-left text-sm font-bold text-amber-950" data-testid="trial-stops-left">{t("gate.trial.left", { count: clock.left })}</p>
                        <p dir={dir} className="text-left text-xs font-medium text-amber-800/70">{t("gate.trial.after")}</p>
                    </div>
                )}
            </div>
            {lines.length > 0 && (
                <div className="mt-4">
                    <p dir={dir} className="text-left text-sm font-semibold text-amber-900/70">{t("gate.trial.stops")}</p>
                    <ul className="mt-2 space-y-1.5">
                        {lines.map(({ key, icon: Icon, text, tag }) => (
                            <li key={key} className="flex items-center gap-3 rounded-2xl bg-white/80 px-3 py-2 dark:bg-white/10" data-testid={`trial-stops-${key}`}>
                                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-(--ink) text-(--nav-accent)">
                                    <Icon className="h-4 w-4" aria-hidden="true" />
                                </span>
                                <span dir={dir} className="min-w-0 flex-1 text-left text-sm text-foreground">{text}</span>
                                {tag && <span dir={dir} className="shrink-0 text-xs text-muted-foreground">{tag}</span>}
                            </li>
                        ))}
                    </ul>
                </div>
            )}
            <div className="mt-4 flex flex-wrap gap-2">
                <Link href={choosePlanHref("growth")} data-plan-button className={cn("inline-flex items-center rounded-2xl px-5 py-2.5 text-sm font-bold", PLAN_BUTTON)}>
                    <span dir={dir}>{t("gate.trial.stay")}</span>
                </Link>
                <Link href={BILLING_SETTINGS_PATH} className={cn("inline-flex items-center rounded-2xl px-4 py-2.5 text-sm font-semibold", PLAN_BUTTON_SOFT)}>
                    <span dir={dir}>{t("gate.trial.plans")}</span>
                </Link>
            </div>
        </div>
    );
}
