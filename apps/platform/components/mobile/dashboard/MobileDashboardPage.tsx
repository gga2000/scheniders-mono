"use client";

import { ChevronLeft, ChevronRight, CloudAlert, WifiOff } from "lucide-react";
import { useMemo } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { PhoneEmpty } from "@/components/mobile/shell/phone-empty";
import { PhonePullRefresh } from "@/components/mobile/shell/phone-pull-refresh";
import { WorkLine } from "@/components/mobile/shell/work-line";
import { QuietLink } from "@/components/layout/quiet-link";
import { FinancialValue } from "@/components/ui/financial-value";
import { useAuth } from "@/hooks/use-auth";
import { useDashboardMetricsQuery } from "@/hooks/use-dashboard-metrics-query";
import { useOpening } from "@/hooks/use-first-text";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { useLoadFailureHint } from "@/hooks/use-load-failure-hint";
import { waitingOrdersQuery } from "@/hooks/use-order-run";
import { useStatusLabel } from "@/hooks/use-status-label";
import { useOrdersPerDay } from "@/hooks/use-orders-per-day";
import { useOrdersAggregates } from "@/hooks/use-orders-aggregates";
import { useStuckInTransit } from "@/hooks/use-stuck-in-transit";
import { ordersDrillQuery } from "@/lib/analytics/dashboard-calculations";
import { homeNeeds } from "@/lib/analytics/home-needs";
import { getStatusBadgeStyle } from "@/lib/order-format-utils";
import { isRunStatus, type RunStatus } from "@/lib/orders/order-run";
import { ALL_ORDER_STATUSES } from "@/lib/schemas";
import { addDaysToDayKey, baghdadDayKey } from "@/lib/order-window";
import type { Order } from "@/lib/supabase";
import { cn } from "@/lib/utils";
import { useOrderStore } from "@/store/use-order-store";
import { HillChart } from "@scheniders/ui/hill-chart";
import { HOME_STACK, HomeOutline, SALES_NUMBER } from "./home-outline";
import { AllClear, NEED_LINE, NeedsField, TodayTiles, WeekField } from "./home-parts";

const isOrderStatus = (status: string): status is Order["status"] => ALL_ORDER_STATUSES.some((known) => known === status);

/** The Orders chip colour of a status the server names; an unknown one stays plain. */
const badgeStyle = (status: string): string => isOrderStatus(status) ? getStatusBadgeStyle(status) : "bg-foreground/10 text-foreground";

/** The last seven Baghdad days as hill points, today last; a day without orders is a zero. */
function weekPoints(perDay: Record<string, number>, today: string, locale: string) {
    const weekday = new Intl.DateTimeFormat(locale, { weekday: "short", timeZone: "UTC" });
    return Array.from({ length: 7 }, (_, index) => {
        const day = addDaysToDayKey(today, index - 6);
        return { label: weekday.format(new Date(`${day}T12:00:00Z`)), value: perDay[day] ?? 0 };
    });
}

/**
 * The phone app's Home: what needs the merchant now, each line with its own
 * button, then today's two numbers and where the orders are. Orders to call
 * open one after another; the rest open as a list. Server numbers only
 * (ORD-2): the work counts are the Orders chips' own counts, so a line and
 * the list it opens always agree.
 */
export function MobileDashboardPage() {
    const metricsQuery = useDashboardMetricsQuery("all");
    const metrics = metricsQuery.data;
    const aggregatesQuery = useOrdersAggregates({});
    const statusCounts = aggregatesQuery.data?.status_counts;
    const { stuckIds } = useStuckInTransit({ afterList: false });
    const todayKey = baghdadDayKey();
    const weekQuery = useOrdersPerDay(addDaysToDayKey(todayKey, -6), todayKey);
    const { t, language } = useLanguage();
    const dir = useTextDir();
    const statusLabel = useStatusLabel();
    const failureHint = useLoadFailureHint();
    const { tenantId } = useAuth();
    const queryClient = useQueryClient();
    const Chevron = language === "ar" ? ChevronLeft : ChevronRight;

    const needs = useMemo(() => (statusCounts ? homeNeeds(statusCounts, stuckIds.length) : null), [statusCounts, stuckIds]);

    /** Orders to call open one after another. They are read while the thumb is still down, so the first is there when Orders opens. */
    const callsLink = (status: RunStatus) => ({
        onTouchStart: () => {
            if (tenantId) void queryClient.prefetchQuery(waitingOrdersQuery(tenantId, status));
        },
        onClick: () => useOrderStore.getState().requestOrderRun(status),
    });

    const failed = [metricsQuery, aggregatesQuery].filter((query) => query.isError && !query.data);
    useOpening((!metrics || !needs) && failed.length === 0);

    if (!metrics || !needs) {
        if (failed.length === 0) return <HomeOutline />;
        const failure = failureHint(failed[0].error);
        return (
            <div dir={dir} className={HOME_STACK}>
                <PhoneEmpty
                    alert
                    name="failed"
                    icon={failure.kind === "network" ? WifiOff : CloudAlert}
                    title={t("phone.home.loadFailed")}
                    text={failure.hint}
                    action={{ label: t("phone.home.retry"), onClick: () => { for (const query of failed) void query.refetch(); } }}
                />
            </div>
        );
    }

    const today = metrics.todayStrip;
    // «حالات ثانية» gathers several statuses, so no one Orders chip shows it.
    const stages = metrics.pipeline.filter((stage) => stage.count > 0 && isOrderStatus(stage.status));

    const recent = metrics.recentOrders.slice(0, 4);
    const week = weekQuery.data ? weekPoints(weekQuery.data, todayKey, language === "ar" ? "ar-IQ-u-nu-latn" : "en-GB") : null;

    const refresh = async () => {
        await Promise.all([metricsQuery.refetch(), aggregatesQuery.refetch(), weekQuery.refetch()]);
    };

    return (
        <PhonePullRefresh onRefresh={refresh}>
            <div data-testid="phone-home" dir={dir} className={HOME_STACK}>
                {needs.length === 0 ? <AllClear /> : (
                    <NeedsField waiting={needs.reduce((sum, need) => sum + need.count, 0)}>
                        {needs.map((need, index) => (
                            <li key={need.id}>
                                <QuietLink href={need.href} data-testid={`phone-home-need-${need.id}`} className={NEED_LINE} {...(isRunStatus(need.id) && callsLink(need.id))}>
                                    <WorkLine
                                        count={need.count}
                                        label={t(`phone.home.need.${need.id}`)}
                                        action={t(isRunStatus(need.id) ? "phone.home.start" : "phone.home.open")}
                                        gold={index === 0}
                                    />
                                </QuietLink>
                            </li>
                        ))}
                    </NeedsField>
                )}

                <TodayTiles
                    orders={today.ordersToday}
                    yesterday={today.ordersYesterday > 0 && t("phone.home.yesterday", { count: today.ordersYesterday })}
                    sales={<FinancialValue amount={today.revenueToday} className={SALES_NUMBER} iconSize={18} />}
                />

                {week && week.some((point) => point.value > 0) && (
                    <WeekField>
                        <HillChart points={week} label={t("phone.home.week")} tone="night" highlight={week.length - 1} className="min-h-0 flex-1" />
                    </WeekField>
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
                                    <span className="text-[15px] font-medium text-foreground">{statusLabel(stage.status)}</span>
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
        </PhonePullRefresh>
    );
}
