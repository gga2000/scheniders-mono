"use client";

import { AlertTriangle, Check, ChevronLeft, ChevronRight } from "lucide-react";
import { useMemo } from "react";
import { QuietLink } from "@/components/layout/quiet-link";
import { FinancialValue } from "@/components/ui/financial-value";
import { useAuth } from "@/hooks/use-auth";
import { useDashboardMetricsQuery } from "@/hooks/use-dashboard-metrics-query";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { useOrdersAggregates } from "@/hooks/use-orders-aggregates";
import { baghdadHour, ordersDrillQuery } from "@/lib/analytics/dashboard-calculations";
import { workQueueFromStatusCounts } from "@/lib/analytics/dashboard-work-queue";
import { cn } from "@/lib/utils";
import { PageSkeleton } from "@scheniders/ui/skeletons";

/** The stage names the computer's pipeline uses, so a stage reads the same on both. */
const STAGE_LABEL_KEYS: Record<string, string> = {
    new: "dashboard.pipeline.new",
    contacted: "dashboard.pipeline.contacted",
    confirmed: "dashboard.pipeline.confirmed",
    in_transit: "dashboard.pipeline.inTransit",
    delivered: "dashboard.pipeline.delivered",
    completed: "dashboard.pipeline.completed",
};

interface Need {
    id: string;
    count: number;
    labelKey: string;
    href: string;
    /** The first line is the one to start on. */
    actionKey: "phone.home.start" | "phone.home.open";
}

/**
 * The phone app's Home: what needs the merchant now, each line with its own
 * button, then today's two numbers and where the orders are. Server numbers
 * only (ORD-2): the work counts are the Orders chips' own counts, so a line
 * and the list it opens always agree.
 */
export function MobileDashboardPage() {
    const metricsQuery = useDashboardMetricsQuery("all");
    const metrics = metricsQuery.data;
    const aggregatesQuery = useOrdersAggregates({});
    const { t, language } = useLanguage();
    const dir = useTextDir();
    const { profile } = useAuth();
    const Chevron = language === "ar" ? ChevronLeft : ChevronRight;

    const needs = useMemo<Need[] | undefined>(() => {
        if (!aggregatesQuery.data || !metrics) return undefined;
        const queue = workQueueFromStatusCounts(aggregatesQuery.data.status_counts);
        const drill = (status: string) => `/orders?${ordersDrillQuery(status, "all")}`;
        const lines: Omit<Need, "actionKey">[] = [
            { id: "new", count: queue.newOrders, labelKey: "phone.home.need.new", href: drill("new") },
            { id: "contacted", count: queue.contactedOrders, labelKey: "phone.home.need.contacted", href: drill("contacted") },
            { id: "confirmed", count: queue.confirmedOrders, labelKey: "phone.home.need.confirmed", href: drill("confirmed") },
            { id: "stuck", count: metrics.urgency.stuckInTransit, labelKey: "phone.home.need.stuck", href: drill("in_transit") },
        ];
        return lines
            .filter((line) => line.count > 0)
            .map((line, index) => ({ ...line, actionKey: index === 0 ? "phone.home.start" : "phone.home.open" }));
    }, [aggregatesQuery.data, metrics]);

    if (!metrics && !metricsQuery.isError) return <PageSkeleton />;

    if (!metrics) {
        return (
            <div className="grid min-h-[60vh] place-items-center p-6" role="alert">
                <div className="w-full space-y-4 rounded-3xl bg-[var(--card-bg)] p-6 text-center">
                    <p className="text-base font-semibold text-foreground">{t("phone.home.loadFailed")}</p>
                    <button
                        type="button"
                        onClick={() => void metricsQuery.refetch()}
                        disabled={metricsQuery.isFetching}
                        className="min-h-[48px] w-full rounded-2xl bg-foreground px-5 text-base font-bold text-background disabled:opacity-60"
                    >
                        {t("phone.home.retry")}
                    </button>
                </div>
            </div>
        );
    }

    const hour = baghdadHour(new Date());
    const greeting = t(hour < 12 ? "dashboard.greeting.morning" : hour < 18 ? "dashboard.greeting.afternoon" : "dashboard.greeting.evening");
    const today = metrics.todayStrip;
    // «حالات ثانية» gathers several statuses, so no one Orders chip shows it.
    const stages = metrics.pipeline.filter((stage) => stage.count > 0 && stage.status in STAGE_LABEL_KEYS);

    return (
        <div data-testid="phone-home" dir={dir} className="space-y-4 px-4 pb-6 pt-1">
            <header>
                <h1 className="truncate text-[26px] font-bold leading-tight text-foreground">
                    {profile?.display_name ? t("dashboard.greeting.withName", { greeting, name: profile.display_name }) : greeting}
                </h1>
            </header>

            {needs === undefined ? (
                <div aria-hidden className="h-40 animate-pulse rounded-3xl bg-[var(--card-bg)]" />
            ) : needs.length === 0 ? (
                <section className="flex items-center gap-3 rounded-3xl bg-[var(--card-bg)] p-5">
                    <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-[var(--nav-accent)] text-[var(--nav-accent-fg)]">
                        <Check className="h-6 w-6" strokeWidth={2.4} />
                    </span>
                    <div>
                        <h2 className="text-base font-bold text-foreground">{t("phone.home.allClear")}</h2>
                        <p className="text-sm text-[var(--foreground-muted)]">{t("phone.home.allClearBody")}</p>
                    </div>
                </section>
            ) : (
                <section aria-labelledby="phone-home-needs" className="rounded-3xl bg-[#1B1917] p-2 text-white">
                    <h2 id="phone-home-needs" className="flex items-center gap-2 px-3 pb-1 pt-2.5 text-sm font-bold text-[#EFFF00]">
                        <AlertTriangle className="h-4 w-4" />
                        {t("phone.home.needsYou")}
                    </h2>
                    <ul>
                        {needs.map((need, index) => (
                            <li key={need.id}>
                                <QuietLink
                                    href={need.href}
                                    data-testid={`phone-home-need-${need.id}`}
                                    className="flex min-h-[60px] items-center gap-3 rounded-2xl px-3 active:bg-white/10"
                                >
                                    <span className="w-9 shrink-0 text-center text-2xl font-bold tabular-nums">{need.count}</span>
                                    <span className="min-w-0 flex-1 text-[15px] font-medium leading-snug">{t(need.labelKey)}</span>
                                    <span
                                        className={cn(
                                            "flex h-11 shrink-0 items-center gap-1 rounded-full px-4 text-sm font-bold",
                                            index === 0 ? "bg-[#EFFF00] text-[#111111]" : "bg-white/12 text-white",
                                        )}
                                    >
                                        {t(need.actionKey)}
                                        <Chevron className="h-4 w-4" />
                                    </span>
                                </QuietLink>
                            </li>
                        ))}
                    </ul>
                </section>
            )}

            <section aria-label={t("phone.home.today")} className="grid grid-cols-2 gap-3">
                <div className="rounded-3xl bg-[var(--card-bg)] p-4">
                    <p className="text-sm text-[var(--foreground-muted)]">{t("phone.home.ordersToday")}</p>
                    <p className="mt-1 text-[32px] font-bold leading-none text-foreground tabular-nums">{today.ordersToday}</p>
                    {today.ordersYesterday > 0 && (
                        <p className="mt-2 text-[13px] text-[var(--foreground-muted)]">{t("phone.home.yesterday", { count: today.ordersYesterday })}</p>
                    )}
                </div>
                <div className="rounded-3xl bg-[var(--card-bg)] p-4">
                    <p className="text-sm text-[var(--foreground-muted)]">{t("phone.home.salesToday")}</p>
                    <FinancialValue amount={today.revenueToday} className="mt-1 block text-[22px] font-bold leading-tight text-foreground tabular-nums" iconSize={18} />
                </div>
            </section>

            {stages.length > 0 && (
                <section aria-labelledby="phone-home-pipeline" className="space-y-2">
                    <h2 id="phone-home-pipeline" className="px-1 text-sm font-bold text-[var(--foreground-muted)]">{t("phone.home.pipeline")}</h2>
                    <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none]">
                        {stages.map((stage) => (
                            <QuietLink
                                key={stage.status}
                                href={`/orders?${ordersDrillQuery(stage.status, "all")}`}
                                className="flex min-h-[48px] shrink-0 items-center gap-2 rounded-2xl bg-[var(--card-bg)] px-4 active:scale-[0.98]"
                            >
                                <span aria-hidden className="h-2.5 w-2.5 rounded-full" style={{ background: stage.color }} />
                                <span className="text-[15px] font-medium text-foreground">{t(STAGE_LABEL_KEYS[stage.status])}</span>
                                <span className="text-[17px] font-bold text-foreground tabular-nums">{stage.count}</span>
                            </QuietLink>
                        ))}
                    </div>
                </section>
            )}
        </div>
    );
}
