"use client";

import { Clock, Loader2, RefreshCw, Users } from "lucide-react";
import { formatWhole } from "@/components/finances/summary/money";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { getOrderAge } from "@/lib/order-format-utils";
import { cn } from "@/lib/utils";
import type { EmployeeActivityMetrics } from "@/hooks/use-employee-metrics";

interface TrueEmployeePerformanceProps {
    data: EmployeeActivityMetrics[];
    loading?: boolean;
    error?: string | null;
    onRefresh?: () => void;
}

const CARD = "rounded-3xl border border-[var(--card-border)] bg-[var(--card-bg)]";
const GRID = "grid-cols-[32px_minmax(0,220px)_minmax(0,1fr)_88px_96px_88px_96px]";

/**
 * «الفريق»: who worked on the period's orders, as a list ranked by what they
 * did (every create, status change, edit and print the activity log holds).
 * A teammate who delivers nothing is not marked down: delivery is the
 * courier's step, not a staff action, so it is not a column.
 */
export function TrueEmployeePerformance({ data, loading, error, onRefresh }: TrueEmployeePerformanceProps) {
    const { t, language } = useLanguage();
    const dir = useTextDir();

    if (loading) {
        return (
            <div className={cn(CARD, "flex items-center justify-center p-10")}>
                <div className="text-center">
                    <Loader2 className="mx-auto mb-2 size-7 animate-spin text-muted" aria-hidden="true" />
                    <p className="text-[13px] text-muted"><bdi>{t("reports.team.loading")}</bdi></p>
                </div>
            </div>
        );
    }

    if (error) {
        return (
            <div className="rounded-3xl border border-rose-500/25 bg-rose-500/10 p-8 text-center">
                <p className="mb-2 text-rose-700 dark:text-rose-300">{error}</p>
                {onRefresh && (
                    <button type="button" onClick={onRefresh} className="text-[13px] font-medium text-rose-700 underline underline-offset-4 dark:text-rose-300">
                        {t("reports.common.retry")}
                    </button>
                )}
            </div>
        );
    }

    if (data.length === 0) {
        return (
            <div className={cn(CARD, "p-10 text-center")}>
                <Users className="mx-auto mb-3 size-9 text-muted" aria-hidden="true" />
                <h3 className="text-[17px] font-semibold text-foreground">{t("reports.team.empty")}</h3>
                <p className="mt-1 text-[13px] text-muted">{t("reports.team.emptyDesc")}</p>
            </div>
        );
    }

    const ranked = [...data].sort((a, b) => b.totalActions - a.totalActions);
    const maxActions = Math.max(...ranked.map((e) => e.totalActions), 1);
    const onlineCount = ranked.filter((e) => e.isOnline).length;
    const last = ranked.reduce<Date | null>((latest, e) => (e.mostRecentAction && (!latest || e.mostRecentAction > latest) ? e.mostRecentAction : latest), null);
    const head = "text-[12px] font-medium text-muted";

    return (
        <section className={cn(CARD, "p-6")} data-testid="team-list">
            <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                    <h2 className="text-[17px] font-semibold text-foreground">{t("reports.team.title")}</h2>
                    <p className="mt-0.5 text-left text-[13px] text-muted" dir={dir}>
                        <bdi>{t("reports.team.activeMembers", { count: ranked.length })}</bdi>
                        {onlineCount > 0 && <bdi> · {t("reports.team.online", { n: onlineCount })}</bdi>}
                    </p>
                </div>
                {onRefresh && (
                    <button
                        type="button"
                        onClick={onRefresh}
                        className="rounded-xl p-2 text-muted transition-colors hover:bg-stone-500/10 hover:text-foreground"
                        title={t("reports.common.refresh")}
                    >
                        <RefreshCw className="size-4" aria-hidden="true" />
                    </button>
                )}
            </div>

            <div className={cn("mt-4 grid items-center gap-4 border-b border-[var(--card-border)] pb-2", GRID)}>
                <span aria-hidden="true" />
                <span className={head}>{t("reports.team.col.member")}</span>
                <span aria-hidden="true" />
                <span className={cn(head, "text-end")}>{t("reports.team.actions")}</span>
                <span className={cn(head, "text-end")}>{t("reports.team.created")}</span>
                <span className={cn(head, "text-end")}>{t("reports.team.confirmed")}</span>
                <span className={cn(head, "text-end")}>{t("reports.team.avgDay")}</span>
            </div>

            <ol>
                {ranked.map((member, index) => (
                    <li
                        key={member.userId}
                        className={cn("grid items-center gap-4 border-b border-[var(--card-border)] py-2.5 last:border-b-0", GRID)}
                        data-member={member.userId}
                    >
                        <span className="text-[13px] font-medium tabular-nums text-muted">{index + 1}</span>
                        <span className="min-w-0 text-left">
                            <span className="flex items-center gap-1.5">
                                <span className="truncate text-[14px] font-semibold text-foreground"><bdi>{member.displayName}</bdi></span>
                                {member.isOnline && <span className="size-2 shrink-0 rounded-full bg-[#13a06a]" aria-hidden="true" />}
                            </span>
                            <span className="block truncate text-[12px] text-muted" dir="ltr">{member.userEmail}</span>
                        </span>
                        <span className="relative h-2 overflow-hidden rounded-full bg-stone-500/10" aria-hidden="true">
                            <span
                                className="absolute inset-y-0 start-0 rounded-full bg-stone-900 dark:bg-stone-200"
                                style={{ width: `${Math.max((member.totalActions / maxActions) * 100, member.totalActions > 0 ? 2 : 0)}%` }}
                            />
                        </span>
                        <span className="text-end text-[15px] font-semibold tabular-nums text-foreground">{formatWhole(member.totalActions)}</span>
                        <span className="text-end text-[14px] tabular-nums text-foreground">{formatWhole(member.ordersCreated)}</span>
                        <span className="text-end text-[14px] tabular-nums text-foreground">{formatWhole(member.confirmedOrders)}</span>
                        <span className="text-end text-[14px] tabular-nums text-muted">{formatWhole(member.avgActionsPerDay)}</span>
                    </li>
                ))}
            </ol>

            {last && (
                <p className="mt-3 flex items-center gap-1.5 border-t border-[var(--card-border)] pt-3 text-[12px] text-muted">
                    <Clock className="size-3.5" aria-hidden="true" />
                    <bdi>{t("reports.team.lastActivity", { when: getOrderAge(last, language) })}</bdi>
                </p>
            )}
        </section>
    );
}
