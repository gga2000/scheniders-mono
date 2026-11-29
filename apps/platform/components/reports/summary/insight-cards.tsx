"use client";

import type { ReactNode } from "react";
import { ArrowUpRight, Megaphone, PhoneCall, Truck, Users, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { formatWhole } from "@/components/finances/summary/money";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { channelLabel, resolveChannel } from "@/lib/ad-attribution";
import type { ChannelPerformanceSummary } from "@/lib/analytics/channel-metrics";
import type { CityPerformanceMetrics, TimeAnalysisMetrics } from "@/lib/analytics/reports-calculations";
import type { EmployeeActivityMetrics } from "@/hooks/use-employee-metrics";
import type { ReportsTab } from "@/components/reports/reports-tabs";
import { oneDecimal } from "./duration";

interface InsightCardsProps {
    time: TimeAnalysisMetrics;
    cities: CityPerformanceMetrics[];
    channels: ChannelPerformanceSummary;
    team: { employees: EmployeeActivityMetrics[]; loading: boolean };
    onOpenTab: (tab: ReportsTab) => void;
}

/** A city's average needs a few deliveries behind it before it is called the slowest. */
const MIN_DELIVERED_FOR_SPEED = 3;
const TOP_ROWS = 3;

interface Row {
    key: string;
    label: string;
    value: number;
    shown: string;
}

/**
 * One finding per topic, each opening the tab that holds its detail. The
 * sentence is written from the numbers (the busiest hour, the slowest
 * governorate, the channel with the most orders, the busiest teammate), so the
 * summary says what a merchant would have had to dig for.
 */
export function InsightCards({ time, cities, channels, team, onOpenTab }: InsightCardsProps) {
    const { t } = useLanguage();
    const dir = useTextDir();

    const peak = time.hourlyDistribution.reduce<{ hour: number; count: number } | null>(
        (best, h) => (h.count > 0 && (!best || h.count > best.count) ? h : best),
        null,
    );
    const maxHour = Math.max(1, ...time.hourlyDistribution.map((h) => h.count));

    const slowest = cities
        .filter((c) => c.delivered >= MIN_DELIVERED_FOR_SPEED && c.avgDeliveryDays > 0)
        .reduce<CityPerformanceMetrics | null>((worst, c) => (!worst || c.avgDeliveryDays > worst.avgDeliveryDays ? c : worst), null);
    const cityRows: Row[] = [...cities]
        .sort((a, b) => b.totalOrders - a.totalOrders)
        .slice(0, TOP_ROWS)
        .map((c) => ({ key: c.city, label: c.city, value: c.deliveryRate ?? 0, shown: c.deliveryRate === null ? "—" : `${Math.round(c.deliveryRate)}%` }));

    const topChannel = channels.channels.reduce<ChannelPerformanceSummary["channels"][number] | null>(
        (best, c) => (!best || c.orders > best.orders ? c : best),
        null,
    );
    const channelName = (channel: string | null) =>
        channel === null ? t("reports.insight.noChannel") : channelLabel({ channel: resolveChannel(channel), source: channel }) ?? channel;
    const channelRows: Row[] = [...channels.channels, ...(channels.unattributed ? [channels.unattributed] : [])]
        .sort((a, b) => b.orders - a.orders)
        .slice(0, TOP_ROWS)
        .map((c) => ({ key: c.channel ?? "none", label: channelName(c.channel), value: c.orders, shown: formatWhole(c.orders) }));

    const teamRows: Row[] = [...team.employees]
        .sort((a, b) => b.totalActions - a.totalActions)
        .slice(0, TOP_ROWS)
        .map((e) => ({ key: e.userId, label: e.displayName, value: e.totalActions, shown: formatWhole(e.totalActions) }));

    return (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4" data-testid="insight-cards">
            <Card
                icon={PhoneCall}
                topic={t("reports.tab.calls")}
                headline={peak ? t("reports.insight.peakHour", { hour: formatHour(peak.hour, t) }) : t("reports.insight.none")}
                onOpen={() => onOpenTab("calls")}
                testId="calls"
            >
                <div className="flex h-12 items-end gap-[3px]" aria-hidden="true">
                    {time.hourlyDistribution.map((h) => (
                        <span
                            key={h.hour}
                            className={cn("flex-1 rounded-t-[3px]", peak && h.hour === peak.hour ? "bg-stone-900 dark:bg-[#dcfb3a]" : "bg-stone-300 dark:bg-stone-600")}
                            style={{ height: `${Math.max(4, (h.count / maxHour) * 100)}%` }}
                        />
                    ))}
                </div>
            </Card>
            <Card
                icon={Truck}
                topic={t("reports.tab.delivery")}
                headline={slowest ? t("reports.insight.slowestCity", { city: slowest.city, days: oneDecimal(slowest.avgDeliveryDays) }) : t("reports.insight.none")}
                onOpen={() => onOpenTab("delivery")}
                testId="delivery"
            >
                <Bars rows={cityRows} max={100} color="bg-[#13a06a]" dir={dir} />
            </Card>
            <Card
                icon={Megaphone}
                topic={t("reports.tab.sources")}
                headline={
                    topChannel && channels.totalOrders > 0
                        ? t("reports.insight.topChannel", { pct: Math.round((topChannel.orders / channels.totalOrders) * 100), channel: channelName(topChannel.channel) })
                        : t("reports.insight.noChannels")
                }
                onOpen={() => onOpenTab("sources")}
                testId="sources"
            >
                <Bars rows={channelRows} max={Math.max(1, ...channelRows.map((r) => r.value))} color="bg-[#4f63d8]" dir={dir} />
            </Card>
            <Card
                icon={Users}
                topic={t("reports.tab.team")}
                headline={t("reports.insight.team")}
                onOpen={() => onOpenTab("team")}
                testId="team"
            >
                {team.loading ? (
                    <div className="space-y-2" aria-hidden="true">
                        {[0, 1, 2].map((i) => <div key={i} className="h-3.5 animate-pulse rounded bg-black/5 dark:bg-white/5" />)}
                    </div>
                ) : (
                    <Bars rows={teamRows} max={Math.max(1, ...teamRows.map((r) => r.value))} color="bg-stone-900 dark:bg-stone-200" dir={dir} />
                )}
            </Card>
        </div>
    );
}

/** 17 -> «5 العصر» / "5 PM": the hour a merchant says out loud. */
function formatHour(hour: number, t: (key: string, params?: Record<string, string | number>) => string): string {
    const h12 = hour % 12 === 0 ? 12 : hour % 12;
    const part = hour < 12 ? "morning" : hour < 15 ? "noon" : hour < 18 ? "afternoon" : "evening";
    return t(`reports.insight.hour.${part}`, { h: h12 });
}

function Card({ icon: Icon, topic, headline, onOpen, testId, children }: {
    icon: LucideIcon;
    topic: string;
    headline: string;
    onOpen: () => void;
    testId: string;
    children: ReactNode;
}) {
    const { t } = useLanguage();
    const dir = useTextDir();
    return (
        <button
            type="button"
            onClick={onOpen}
            className="group flex min-w-0 flex-col gap-2.5 rounded-3xl border border-[var(--card-border)] bg-[var(--card-bg)] px-4 py-4 text-left transition-colors hover:border-stone-400"
            data-insight={testId}
        >
            <span className="flex items-center gap-1.5 text-[12px] text-muted">
                <Icon className="size-3.5" aria-hidden="true" />
                {topic}
            </span>
            <span className="text-left text-[14.5px] font-semibold leading-snug text-foreground" dir={dir}>{headline}</span>
            <span className="min-h-[52px]">{children}</span>
            <span className="mt-auto flex items-center gap-1 text-[12px] text-muted group-hover:text-foreground">
                {t("reports.insight.details")}
                <ArrowUpRight className="size-3" aria-hidden="true" />
            </span>
        </button>
    );
}

function Bars({ rows, max, color, dir }: { rows: Row[]; max: number; color: string; dir: "rtl" | "ltr" }) {
    if (rows.length === 0) return null;
    return (
        <span className="grid gap-1.5">
            {rows.map((r) => (
                <span key={r.key} className="grid grid-cols-[minmax(0,1fr)_72px_40px] items-center gap-2 text-[12.5px]">
                    <span className="truncate text-left text-foreground" dir={dir}>{r.label}</span>
                    <span className="relative h-1.5 overflow-hidden rounded-full bg-stone-500/15" aria-hidden="true">
                        <span className={cn("absolute inset-y-0 start-0 rounded-full", color)} style={{ width: `${(r.value / max) * 100}%` }} />
                    </span>
                    <span className="text-end tabular-nums text-muted">{r.shown}</span>
                </span>
            ))}
        </span>
    );
}
