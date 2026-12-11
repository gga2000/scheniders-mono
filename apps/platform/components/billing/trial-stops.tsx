"use client";

import Link from "next/link";
import { MessageCircle, ShieldAlert, Users } from "lucide-react";
import type { TrialReportFacts } from "@scheniders/shared/trial-report";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { useTeamSize } from "@/hooks/use-team-size";
import { BILLING_SETTINGS_PATH, choosePlanHref } from "@/lib/billing/lock-routes";

/**
 * The trial card's day-5 lines (Ali, 2026-12-10, "as drawn"): what the Team
 * tools did for this shop in its trial, in its own numbers, which stop on day
 * 8 if it picks Start; then «كمّل على الفريق» and «شوف الباقات». A line that
 * is 0 is not shown.
 */
export function TrialStops({ facts }: { facts: TrialReportFacts }) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const people = useTeamSize();
    const lines = [
        facts.whatsapp_utility > 0 && { key: "bot", icon: MessageCircle, text: t("gate.trial.bot", { count: facts.whatsapp_utility }) },
        facts.shield_flagged > 0 && { key: "shield", icon: ShieldAlert, text: t("gate.trial.shield", { count: facts.shield_flagged }) },
        people !== null && people > 1 && { key: "team", icon: Users, text: t("gate.trial.team", { count: people }) },
    ].filter((line) => line !== false);

    return (
        <div className="space-y-3" data-testid="trial-stops">
            {lines.length > 0 && (
                <div>
                    <p dir={dir} className="text-left text-sm font-semibold text-foreground">{t("gate.trial.stops")}</p>
                    <ul className="mt-1 divide-y divide-(--card-border)">
                        {lines.map(({ key, icon: Icon, text }) => (
                            <li key={key} className="flex items-center gap-2.5 py-2" data-testid={`trial-stops-${key}`}>
                                <Icon className="h-4 w-4 shrink-0 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
                                <span dir={dir} className="text-left text-sm text-foreground">{text}</span>
                            </li>
                        ))}
                    </ul>
                </div>
            )}
            <div className="flex flex-wrap justify-end gap-2">
                <Link
                    href={BILLING_SETTINGS_PATH}
                    className="inline-flex items-center rounded-xl border border-(--card-border) px-4 py-2.5 text-sm font-semibold text-foreground transition-colors hover:bg-muted/40"
                >
                    <span dir={dir}>{t("gate.trial.plans")}</span>
                </Link>
                <Link
                    href={choosePlanHref("growth")}
                    className="inline-flex items-center rounded-xl bg-emerald-700 px-5 py-2.5 text-sm font-bold text-white transition-opacity hover:opacity-90"
                >
                    <span dir={dir}>{t("gate.trial.stay")}</span>
                </Link>
            </div>
        </div>
    );
}
