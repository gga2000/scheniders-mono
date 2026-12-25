"use client";

import { useMemo } from "react";
import { RefreshCw } from "lucide-react";
import type { ActivityLogEntry } from "@/lib/activity-logger";
import { formatBaghdadDate } from "@/lib/customer-format";
import { formatTime } from "@/lib/order-format-utils";
import { cn } from "@/lib/utils";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { SummaryCard } from "@/components/finances/summary/summary-card";
import { groupActivity } from "./activity-groups";
import { formatActivityDescription, type UserProfile } from "./team-shared";

interface ActivityPanelProps {
    logs: ActivityLogEntry[];
    loading: boolean;
    members: readonly UserProfile[];
    onRefresh: () => void;
}

/** What the team did lately, day by day. */
export function ActivityPanel({ logs, loading, members, onRefresh }: ActivityPanelProps) {
    const { t, language } = useLanguage();
    const dir = useTextDir();
    const days = useMemo(() => groupActivity(logs), [logs]);
    const nameOf = (email: string | null | undefined) =>
        members.find((m) => m.email === email)?.display_name || email?.split("@")[0] || t("team.log.system");

    return (
        <SummaryCard
            title={t("team.feed.title")}
            textDir={dir}
            testId="team-activity"
            action={
                <button
                    type="button"
                    onClick={onRefresh}
                    title={t("team.refresh")}
                    aria-label={t("team.refresh")}
                    className="rounded-full p-1.5 text-muted transition-colors hover:bg-[var(--card-bg-hover)] hover:text-foreground"
                >
                    <RefreshCw className={cn("size-4", loading && "animate-spin")} />
                </button>
            }
        >
            {logs.length === 0 ? (
                <p className="py-8 text-center text-sm text-muted"><bdi>{loading ? t("common.loading") : t("team.feed.empty")}</bdi></p>
            ) : (
                <div className="space-y-5">
                    {days.map(({ day, lines }) => (
                        <div key={day}>
                            <h3 className="mb-1 text-left text-[12.5px] font-semibold text-muted"><bdi>{formatBaghdadDate(lines[0].log.created_at, language)}</bdi></h3>
                            <ul className="divide-y divide-[var(--card-border)]">
                                {lines.map(({ log, times }) => {
                                    const { icon, title, description } = formatActivityDescription(log, t);
                                    return (
                                        <li key={log.id} className="flex items-center gap-3 py-2.5">
                                            <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-[var(--card-bg-hover)]">{icon}</span>
                                            <div className="min-w-0 flex-1">
                                                <p className="truncate text-[13.5px] text-foreground">
                                                    <bdi className="font-semibold">{nameOf(log.user_email)}</bdi>
                                                    <span className="mx-1.5 text-muted" aria-hidden="true">·</span>
                                                    <bdi>{title}</bdi>
                                                    {times > 1 && <span className="ms-2 rounded-full bg-[var(--card-bg-hover)] px-2 py-0.5 text-[11.5px] tabular-nums text-muted">×{times}</span>}
                                                </p>
                                                <p className="truncate text-[12px] text-muted"><bdi>{description}</bdi></p>
                                            </div>
                                            <span className="shrink-0 text-[12px] tabular-nums text-muted"><bdi>{formatTime(log.created_at, language)}</bdi></span>
                                        </li>
                                    );
                                })}
                            </ul>
                        </div>
                    ))}
                </div>
            )}
        </SummaryCard>
    );
}
