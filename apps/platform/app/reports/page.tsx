"use client";

import { Suspense, useCallback, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { useRouter, useSearchParams } from "next/navigation";
import { FileBarChart } from "lucide-react";
import { PageSkeleton } from "@scheniders/ui/skeletons";
import { cn } from "@/lib/utils";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { useReportOrders } from "@/hooks/use-report-orders";
import { useReportsMetrics } from "@/hooks/use-reports-metrics";
import { useEmployeeMetrics } from "@/hooks/use-employee-metrics";
import { useBatchAnalytics } from "@/hooks/use-batch-analytics";
import { useFinancialVisibility } from "@/components/providers/financial-visibility-provider";
import { splitReportOrders } from "@/lib/analytics/report-order-facts";
import { calculateKPIs, calculateOrderFunnel, calculateReturnAnalytics } from "@/lib/analytics/reports-calculations";
import { calculatePeriodComparison } from "@/lib/analytics/source-metrics";
import { calculateOrderSources } from "@/lib/analytics/order-sources";
import { addDaysToDayKey, baghdadDayKey } from "@/lib/order-window";
import { openingReportPreset, reportDaysFromStored, reportPresetDays, reportRangeOf, storedFromReportDays, type ReportDays } from "@/lib/analytics/report-days";
import { readStoredPeriod, writeStoredPeriod } from "@/lib/finance/period-store";
import { exportReportsToCSV, exportReportsToExcel, printOperationalReport } from "@/lib/reports-export";
import { InfoTip } from "@/components/finances/summary/info-tip";
import { PlanGate } from "@/components/plans/plan-gate";
import { usePlanFeature } from "@/hooks/use-plan-feature";
import { ReportsTabs, isReportsTab, type ReportsTab } from "@/components/reports/reports-tabs";
import { ReportsDateChip } from "@/components/reports/reports-date-chip";
import { ReportsExportMenu } from "@/components/reports/reports-export-menu";
// The summary is the first screen, so it loads with the page rather than as its own chunk:
// a chunk arriving after the data pushed the page down (round 15 critic, CLS 0.055).
import { ReportsStrip } from "@/components/reports/summary/reports-strip";
import { ReportsAlerts } from "@/components/reports/summary/reports-alerts";
import { OrdersFunnel } from "@/components/reports/summary/orders-funnel";
import { InsightCards } from "@/components/reports/summary/insight-cards";

const panel = (h: string) => function Loading() {
    return <div className={cn(h, "animate-pulse rounded-3xl bg-black/5 dark:bg-white/5")} />;
};

// Every other tab loads when it is opened.
const ContactHeatmap = dynamic(() => import("@/components/reports/contact-heatmap").then((m) => ({ default: m.ContactHeatmap })), { loading: panel("h-[506px]") });
const TimeAnalysis = dynamic(() => import("@/components/reports/time-analysis").then((m) => ({ default: m.TimeAnalysis })), { loading: panel("h-[506px]") });
const CityPerformance = dynamic(() => import("@/components/reports/city-performance").then((m) => ({ default: m.CityPerformance })), { loading: panel("h-96") });
const RejectionBreakdown = dynamic(() => import("@/components/reports/rejection-breakdown").then((m) => ({ default: m.RejectionBreakdown })), { loading: panel("h-[506px]") });
const ReturnBreakdown = dynamic(() => import("@/components/reports/return-breakdown").then((m) => ({ default: m.ReturnBreakdown })), { loading: panel("h-96") });
const SourcesTable = dynamic(() => import("@/components/reports/sources-table").then((m) => ({ default: m.SourcesTable })), { loading: panel("h-64") });
const TrueEmployeePerformance = dynamic(() => import("@/components/reports/true-employee-performance").then((m) => ({ default: m.TrueEmployeePerformance })), { loading: panel("h-64") });
const BatchAnalytics = dynamic(() => import("@/components/reports/batch-analytics").then((m) => ({ default: m.BatchAnalytics })), { loading: panel("h-64") });

export default function ReportsPage() {
    return (
        <Suspense fallback={<div className="min-h-screen bg-[var(--background)]"><PageSkeleton /></div>}>
            <ReportsContent />
        </Suspense>
    );
}

function ReportsContent() {
    const { t, language } = useLanguage();
    const dir = useTextDir();
    const router = useRouter();
    const searchParams = useSearchParams();
    const rawTab = searchParams?.get("tab");
    const activeTab: ReportsTab = isReportsTab(rawTab) ? rawTab : "summary";
    const openTab = useCallback((tab: ReportsTab) => {
        router.push(tab === "summary" ? "/reports" : `/reports?tab=${tab}`, { scroll: false });
    }, [router]);

    // Start sees the last 7 days (analytics.history): it opens on them, and an
    // older pick shows the lock in place of the numbers, which are not read.
    const history = usePlanFeature("analytics.history");
    const oldestOpenDay = history.allowed ? null : addDaysToDayKey(baghdadDayKey(), -6);
    const [picked, setPicked] = useState<ReportDays | null>(null);
    // The period picked last, here or on Finances. One Start can't see is left
    // out, so the page never opens on a lock the merchant didn't ask for.
    const [shared] = useState(() => reportDaysFromStored(readStoredPeriod(), language));
    const days = useMemo(() => {
        if (picked) return picked;
        if (shared && (oldestOpenDay === null || shared.from >= oldestOpenDay)) return shared;
        return reportPresetDays(openingReportPreset(history.allowed), language);
    }, [picked, shared, oldestOpenDay, history.allowed, language]);
    const setDays = useCallback((next: ReportDays) => {
        setPicked(next);
        writeStoredPeriod(storedFromReportDays(next, readStoredPeriod()));
    }, []);
    const olderLocked = oldestOpenDay !== null && days.from < oldestOpenDay;
    const dateRange = useMemo(() => reportRangeOf(olderLocked ? reportPresetDays("last7", language) : days), [olderLocked, days, language]);
    const { canReveal } = useFinancialVisibility();

    // The range's orders (and the period before it) straight from the server:
    // the shared orders list is a window of the book and would undercount.
    const reportOrders = useReportOrders(dateRange);
    const { current, previous, returns } = useMemo(
        () => splitReportOrders(reportOrders.data ?? [], dateRange),
        [reportOrders.data, dateRange],
    );
    const metrics = useReportsMetrics(current, previous);
    const funnel = useMemo(() => calculateOrderFunnel(current), [current]);
    const previousFunnel = useMemo(() => calculateOrderFunnel(previous), [previous]);
    const previousHours = useMemo(() => calculateKPIs(previous).avgProcessingTime, [previous]);
    // Delivered money now and before, on the same rule as the rest of the page.
    const periodComparison = useMemo(() => calculatePeriodComparison(current, previous), [current, previous]);
    const returnAnalytics = useMemo(() => calculateReturnAnalytics(returns, current), [returns, current]);
    const sources = useMemo(() => calculateOrderSources(current, canReveal), [current, canReveal]);

    const employees = useEmployeeMetrics(dateRange);
    const batches = useBatchAnalytics(dateRange);

    /** Orders on one status chip, for the report's days. */
    const ordersHref = useCallback(
        (status: string) => `/orders?${new URLSearchParams({ status, from: days.from, to: days.to, preset: days.preset ?? "custom" })}`,
        [days],
    );

    const exportData = useCallback(() => ({
        dateRange,
        kpis: metrics.kpis,
        statusFlow: metrics.statusFlow,
        contactAttempts: metrics.contactAttempts,
        cityPerformance: metrics.cityPerformance,
        rejectionReasons: metrics.rejectionReasons,
        timeAnalysis: metrics.timeAnalysis,
        attentionFlags: metrics.attentionFlags,
        t,
        rtl: language === "ar",
    }), [metrics, dateRange, t, language]);

    if (reportOrders.isPending) {
        return <div className="min-h-screen bg-[var(--background)]"><PageSkeleton /></div>;
    }

    if (reportOrders.error) {
        return (
            <div className="flex min-h-screen items-center justify-center bg-[var(--background)]">
                <div className="max-w-md rounded-3xl border border-rose-500/25 bg-rose-500/10 p-8 text-center">
                    <h2 className="mb-2 text-xl font-bold text-rose-900 dark:text-rose-100">{t("reports.errorTitle")}</h2>
                    <p className="text-rose-700 dark:text-rose-200">{reportOrders.error.message}</p>
                    <button
                        type="button"
                        onClick={() => { void reportOrders.refetch(); }}
                        className="mt-5 rounded-xl bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700"
                    >
                        {t("reports.common.retry")}
                    </button>
                </div>
            </div>
        );
    }

    // A period with no orders keeps the page (header, picker, export) and says so in place.
    const periodIsEmpty = !olderLocked && current.length === 0 && returns.length === 0;
    const refreshing = reportOrders.isPlaceholderData;

    return (
        <div className="min-h-screen bg-[var(--background)] pb-16">
            <div
                className={cn("mx-auto max-w-[1480px] space-y-5 px-4 pt-6 transition-opacity md:px-6 lg:px-8", refreshing && "opacity-60")}
                aria-busy={refreshing}
            >
                <header className="flex flex-wrap items-end justify-between gap-4">
                    <div>
                        <h1 className="text-[30px] font-semibold leading-tight tracking-[-0.02em] text-foreground">{t("reports.title")}</h1>
                        <div className="mt-1 flex items-center gap-1.5">
                            <p className="text-left text-[14px] text-muted" dir={dir}>{t("reports.subtitle")}</p>
                            <InfoTip text={t("reports.subtitle.hint")} textDir={dir} testId="reports-counting-rule" />
                        </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                        <ReportsDateChip days={days} onChange={setDays} />
                        <ReportsExportMenu
                            disabled={periodIsEmpty || olderLocked}
                            onExcel={() => exportReportsToExcel(exportData())}
                            onCsv={() => exportReportsToCSV(exportData())}
                            onPrint={() => printOperationalReport(exportData())}
                        />
                    </div>
                </header>

                <ReportsTabs active={activeTab} onChange={openTab} />

                {periodIsEmpty ? (
                    <div className="rounded-3xl border border-[var(--card-border)] bg-[var(--card-bg)] p-12 text-center" data-reports-empty>
                        <FileBarChart className="mx-auto mb-4 size-10 text-muted" aria-hidden />
                        <h2 className="text-xl font-bold text-foreground">{t("reports.noData")}</h2>
                        <p className="mt-2 text-muted">{t("reports.noDataDesc")}</p>
                    </div>
                ) : (
                    <>
                        {activeTab === "summary" && olderLocked && <PlanGate feature="analytics.history">{null}</PlanGate>}
                        {activeTab === "summary" && !olderLocked && (
                            <div className="space-y-5" data-testid="reports-summary">
                                <ReportsStrip
                                    funnel={funnel}
                                    previousFunnel={previousFunnel}
                                    revenue={canReveal ? periodComparison.current.totalRevenue : null}
                                    previousRevenue={canReveal && previous.length > 0 ? periodComparison.previous.totalRevenue : null}
                                    hoursToDeliver={metrics.kpis.avgProcessingTime}
                                    previousHoursToDeliver={previousHours}
                                />
                                <ReportsAlerts flags={metrics.attentionFlags} noResponse={funnel.noResponse} ordersHref={ordersHref} />
                                <OrdersFunnel
                                    funnel={funnel}
                                    returns={{ count: returnAnalytics.totalReturns, value: canReveal ? returnAnalytics.totalReturnValue : null }}
                                    ordersHref={ordersHref}
                                    onOpenReturns={() => openTab("delivery")}
                                />
                                <InsightCards
                                    time={metrics.timeAnalysis}
                                    cities={metrics.cityPerformance}
                                    sources={sources}
                                    team={{ employees: employees.employees, loading: employees.loading }}
                                    onOpenTab={openTab}
                                />
                            </div>
                        )}

                        {activeTab !== "summary" && (
                            <PlanGate feature="reports.full">
                                {activeTab === "calls" && (
                                    <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
                                        <ContactHeatmap data={metrics.contactAttempts} />
                                        <TimeAnalysis data={metrics.timeAnalysis} />
                                    </div>
                                )}

                                {activeTab === "delivery" && (
                                    <div className="space-y-5">
                                        <CityPerformance data={metrics.cityPerformance} />
                                        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
                                            <RejectionBreakdown data={metrics.rejectionReasons} />
                                            <ReturnBreakdown data={returnAnalytics} />
                                        </div>
                                    </div>
                                )}

                                {activeTab === "sources" && <SourcesTable data={sources} />}

                                {activeTab === "team" && (
                                    <TrueEmployeePerformance
                                        data={employees.employees}
                                        loading={employees.loading}
                                        error={employees.error}
                                        onRefresh={employees.refresh}
                                    />
                                )}

                                {activeTab === "batches" && (
                                    <BatchAnalytics
                                        batches={batches.batches}
                                        summary={batches.summary}
                                        loading={batches.loading}
                                        error={batches.error}
                                        onRefresh={batches.refresh}
                                    />
                                )}
                            </PlanGate>
                        )}
                    </>
                )}
            </div>
        </div>
    );
}
