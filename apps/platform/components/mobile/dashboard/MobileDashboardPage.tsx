"use client";

import { Check, ChevronLeft, ChevronRight } from "lucide-react";
import { useMemo } from "react";
import { balooArabic } from "@/app/fonts/baloo";
import { PHONE_DISPLAY, PHONE_LOOK } from "@/components/mobile/shell/phone-look";
import { QuietLink } from "@/components/layout/quiet-link";
import { FinancialValue } from "@/components/ui/financial-value";
import { useAuth } from "@/hooks/use-auth";
import { useDashboardMetricsQuery } from "@/hooks/use-dashboard-metrics-query";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { useStatusLabel } from "@/hooks/use-status-label";
import { useOrdersPerDay } from "@/hooks/use-orders-per-day";
import { useOrdersAggregates } from "@/hooks/use-orders-aggregates";
import { baghdadHour, ordersDrillQuery } from "@/lib/analytics/dashboard-calculations";
import { workQueueFromStatusCounts } from "@/lib/analytics/dashboard-work-queue";
import { getStatusBadgeStyle } from "@/lib/order-format-utils";
import { ALL_ORDER_STATUSES } from "@/lib/schemas";
import { addDaysToDayKey, baghdadDayKey } from "@/lib/order-window";
import { cn } from "@/lib/utils";
import { HILL_TONES, HillChart } from "@scheniders/ui/hill-chart";
import { PageSkeleton } from "@scheniders/ui/skeletons";

/** The stage names the computer's pipeline uses, so a stage reads the same on both. */
const STAGE_LABEL_KEYS: Record<string, string> = {
    new: "orders.status.new",
    contacted: "orders.status.contacted",
    confirmed: "orders.status.confirmed",
    in_transit: "dashboard.pipeline.inTransit",
    delivered: "orders.status.delivered",
    completed: "orders.status.completed",
};

/** The Orders chip colour of a status the server names; an unknown one stays plain. */
function badgeStyle(status: string): string {
    const known = ALL_ORDER_STATUSES.find((candidate) => candidate === status);
    return known ? getStatusBadgeStyle(known) : "bg-foreground/10 text-foreground";
}

/** The last seven Baghdad days as hill points, today last; a day without orders is a zero. */
function weekPoints(perDay: Record<string, number>, today: string, locale: string) {
    const weekday = new Intl.DateTimeFormat(locale, { weekday: "short", timeZone: "UTC" });
    return Array.from({ length: 7 }, (_, index) => {
        const day = addDaysToDayKey(today, index - 6);
        return { label: weekday.format(new Date(`${day}T12:00:00Z`)), value: perDay[day] ?? 0 };
    });
}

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
    const todayKey = baghdadDayKey();
    const weekQuery = useOrdersPerDay(addDaysToDayKey(todayKey, -6), todayKey);
    const { t, language } = useLanguage();
    const dir = useTextDir();
    const statusLabel = useStatusLabel();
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

    const recent = metrics.recentOrders.slice(0, 4);
    const week = weekQuery.data ? weekPoints(weekQuery.data, todayKey, language === "ar" ? "ar-IQ-u-nu-latn" : "en-GB") : null;
    const waiting = needs?.reduce((sum, need) => sum + need.count, 0) ?? 0;

    return (
        <div data-testid="phone-home" dir={dir} className={cn(balooArabic.variable, "space-y-3 px-4 pb-6 pt-1")}>
            <header>
                <h1 className={cn(PHONE_DISPLAY, "truncate text-[22px] font-bold leading-tight text-foreground")}>
                    {profile?.display_name ? t("dashboard.greeting.withName", { greeting, name: profile.display_name }) : greeting}
                </h1>
            </header>

            {needs === undefined ? (
                <div aria-hidden className="h-64 animate-pulse rounded-[32px] bg-[var(--card-bg)]" />
            ) : needs.length === 0 ? (
                <section className="flex items-center gap-4 rounded-[32px] p-6 text-white" style={{ background: PHONE_LOOK.ink }}>
                    <span className="grid h-14 w-14 shrink-0 place-items-center rounded-full" style={{ background: PHONE_LOOK.gold, color: PHONE_LOOK.ink }}>
                        <Check className="h-7 w-7" strokeWidth={2.6} />
                    </span>
                    <div>
                        <h2 className={cn(PHONE_DISPLAY, "text-[22px] font-bold leading-tight")}>{t("phone.home.allClear")}</h2>
                        <p className="mt-0.5 text-[15px] text-white/70">{t("phone.home.allClearBody")}</p>
                    </div>
                </section>
            ) : (
                // One picture: the red field carries the number, the ink block under it the work.
                <section aria-labelledby="phone-home-needs" className="overflow-hidden rounded-[32px] text-white" style={{ background: PHONE_LOOK.red }}>
                    <div className="flex items-end justify-between gap-3 px-6 pb-4 pt-5">
                        <div className="min-w-0">
                            <h2 id="phone-home-needs" className={cn(PHONE_DISPLAY, "text-[22px] font-bold leading-tight")}>{t("phone.home.needsYou")}</h2>
                            <p className="mt-0.5 text-[15px] font-medium text-white/80">{t("phone.home.waiting")}</p>
                        </div>
                        <p className="text-[84px] font-extrabold leading-[0.82] tracking-tight tabular-nums" data-testid="phone-home-waiting">{waiting}</p>
                    </div>
                    <ul className="rounded-t-[28px] p-2" style={{ background: PHONE_LOOK.ink }}>
                        {needs.map((need, index) => (
                            <li key={need.id}>
                                <QuietLink
                                    href={need.href}
                                    data-testid={`phone-home-need-${need.id}`}
                                    className="flex min-h-[64px] items-center gap-3 rounded-[20px] px-3 active:bg-white/10"
                                >
                                    <span className="w-9 shrink-0 text-center text-[26px] font-bold leading-none tabular-nums">{need.count}</span>
                                    <span className="min-w-0 flex-1 text-[16px] font-medium leading-snug">{t(need.labelKey)}</span>
                                    <span
                                        className={cn("flex h-11 shrink-0 items-center gap-1 rounded-full px-4 text-[15px] font-bold", index !== 0 && "bg-white/12 text-white")}
                                        style={index === 0 ? { background: PHONE_LOOK.gold, color: PHONE_LOOK.ink } : undefined}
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
                <div className="flex min-h-[132px] flex-col justify-between rounded-[28px] bg-[var(--card-bg)] p-5">
                    <p className="text-[15px] font-medium text-[var(--foreground-muted)]">{t("phone.home.ordersToday")}</p>
                    <div>
                        <p className="text-[48px] font-extrabold leading-none tracking-tight text-foreground tabular-nums">{today.ordersToday}</p>
                        {today.ordersYesterday > 0 && (
                            <p className="mt-1.5 text-[13px] text-[var(--foreground-muted)]">{t("phone.home.yesterday", { count: today.ordersYesterday })}</p>
                        )}
                    </div>
                </div>
                <div className="flex min-h-[132px] flex-col justify-between rounded-[28px] bg-[var(--card-bg)] p-5">
                    <p className="text-[15px] font-medium text-[var(--foreground-muted)]">{t("phone.home.salesToday")}</p>
                    <FinancialValue amount={today.revenueToday} className="block text-[24px] font-extrabold leading-tight text-foreground tabular-nums" iconSize={18} />
                </div>
            </section>

            {week && week.some((point) => point.value > 0) && (
                <section aria-labelledby="phone-home-week" className="flex h-[230px] flex-col overflow-hidden rounded-[32px] text-white" style={{ background: HILL_TONES.night.sky }}>
                    <h2 id="phone-home-week" className={cn(PHONE_DISPLAY, "px-6 pt-5 text-[20px] font-bold leading-tight")}>{t("phone.home.week")}</h2>
                    <HillChart points={week} label={t("phone.home.week")} tone="night" highlight={week.length - 1} className="min-h-0 flex-1" />
                </section>
            )}

            {stages.length > 0 && (
                <section aria-labelledby="phone-home-pipeline" className="space-y-2">
                    <h2 id="phone-home-pipeline" className="px-1 pt-2 text-[15px] font-bold text-foreground">{t("phone.home.pipeline")}</h2>
                    <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none]">
                        {stages.map((stage) => (
                            <QuietLink
                                key={stage.status}
                                href={`/orders?${ordersDrillQuery(stage.status, "all")}`}
                                className="flex min-h-[52px] shrink-0 items-center gap-2.5 rounded-full bg-[var(--card-bg)] px-5 active:scale-[0.98]"
                            >
                                <span aria-hidden className="h-2.5 w-2.5 rounded-full" style={{ background: stage.color }} />
                                <span className="text-[15px] font-medium text-foreground">{t(STAGE_LABEL_KEYS[stage.status])}</span>
                                <span className="text-[17px] font-bold text-foreground tabular-nums">{stage.count}</span>
                            </QuietLink>
                        ))}
                    </div>
                </section>
            )}

            {recent.length > 0 && (
                <section aria-labelledby="phone-home-recent" className="space-y-2">
                    <div className="flex items-center justify-between px-1 pt-2">
                        <h2 id="phone-home-recent" className="text-[15px] font-bold text-foreground">{t("phone.home.recent")}</h2>
                        <QuietLink href="/orders" className="flex min-h-[44px] items-center gap-1 text-[15px] font-bold text-foreground">
                            {t("phone.home.allOrders")}
                            <Chevron className="h-4 w-4" />
                        </QuietLink>
                    </div>
                    <ul className="overflow-hidden rounded-[28px] bg-[var(--card-bg)]">
                        {recent.map((order, index) => (
                            <li key={order.id} className={cn(index > 0 && "border-t border-[var(--card-border)]/60")}>
                                <QuietLink href={`/orders?order=${order.id}`} className="flex min-h-[68px] items-center gap-3 px-4 py-2.5 active:bg-foreground/[0.04]">
                                    <span className="min-w-0 flex-1">
                                        <span className="block truncate text-[16px] font-bold text-foreground">{order.customer_name}</span>
                                        <span className="block truncate text-[14px] text-[var(--foreground-muted)]">{order.items?.map((item) => item.name).join("، ")}</span>
                                    </span>
                                    <span className="flex shrink-0 flex-col items-end gap-1">
                                        <span className={cn("rounded-full px-2.5 py-0.5 text-[12px] font-bold", badgeStyle(order.status))}>{statusLabel(order.status, false)}</span>
                                        {order.price != null && <FinancialValue amount={order.price} className="text-[14px] font-bold text-foreground tabular-nums" iconSize={14} />}
                                    </span>
                                </QuietLink>
                            </li>
                        ))}
                    </ul>
                </section>
            )}
        </div>
    );
}
