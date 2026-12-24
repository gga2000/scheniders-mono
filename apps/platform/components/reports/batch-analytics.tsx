"use client";

import { Loader2, RefreshCw } from "lucide-react";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import type { BatchMetrics, BatchAnalyticsSummary } from "@/lib/analytics/batch-metrics";
import { runTitle } from "@/lib/print-runs";
import { formatIQD } from "@/lib/utils";
import { getOrderAge } from "@/lib/order-format-utils";
import { formatWhole } from "@/components/finances/summary/money";
import { BarList } from "./bar-list";
import { ReportCard } from "./report-card";

interface BatchAnalyticsProps {
    batches: BatchMetrics[];
    summary: BatchAnalyticsSummary;
    loading?: boolean;
    error?: string | null;
    onRefresh?: () => void;
}

const RECENT_BATCHES = 5;
const GOOD_RATE = 80;
const OK_RATE = 60;

function rateColor(rate: number): string {
    if (rate >= GOOD_RATE) return "text-[#13a06a]";
    if (rate >= OK_RATE) return "text-amber-600 dark:text-amber-400";
    if (rate > 0) return "text-[#e1486a]";
    return "text-muted";
}

export function BatchAnalytics({ batches, summary, loading, error, onRefresh }: BatchAnalyticsProps) {
    const { t, language } = useLanguage();
    const dir = useTextDir();

    if (loading) {
        return (
            <ReportCard title={t("reports.batch.title")} testId="reports-batches">
                <div className="flex items-center justify-center gap-2 py-10 text-[13px] text-muted" role="status">
                    <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                    <bdi>{t("reports.batch.loading")}</bdi>
                </div>
            </ReportCard>
        );
    }

    if (error) {
        return (
            <ReportCard title={t("reports.batch.title")} testId="reports-batches">
                <p className="text-left text-[13px] text-[#e1486a]" dir={dir}>{error}</p>
                {onRefresh && (
                    <button type="button" onClick={onRefresh} className="mt-2 text-[13px] font-medium text-foreground underline underline-offset-4">
                        {t("reports.common.retry")}
                    </button>
                )}
            </ReportCard>
        );
    }

    if (batches.length === 0) {
        return (
            <ReportCard title={t("reports.batch.title")} testId="reports-batches">
                <p className="text-left text-[14px] font-semibold text-foreground" dir={dir}>{t("reports.batch.empty")}</p>
                <p className="mt-1 text-left text-[13px] text-muted" dir={dir}>{t("reports.batch.emptyDesc")}</p>
            </ReportCard>
        );
    }

    const figures = [
        { key: "total", label: t("reports.batch.total"), value: formatWhole(summary.totalBatches) },
        { key: "orders", label: t("reports.batch.orders"), value: formatWhole(summary.totalOrders) },
        { key: "value", label: t("reports.batch.value"), value: formatIQD(summary.totalValue) },
        { key: "rate", label: t("reports.batch.avgDelivery"), value: `${summary.avgDeliveryRate.toFixed(0)}%` },
    ];

    return (
        <ReportCard
            title={t("reports.batch.title")}
            subtitle={<bdi>{t("reports.batch.shipped", { count: summary.totalBatches })}</bdi>}
            aside={onRefresh && (
                <button
                    type="button"
                    onClick={onRefresh}
                    className="rounded-full p-2 text-muted transition-colors hover:text-foreground"
                    title={t("reports.common.refresh")}
                    aria-label={t("reports.common.refresh")}
                >
                    <RefreshCw className="size-4" aria-hidden="true" />
                </button>
            )}
            testId="reports-batches"
        >
            <dl className="grid grid-cols-2 gap-y-4 md:grid-cols-4">
                {figures.map((f) => (
                    <div key={f.key} className="border-[var(--card-border)] px-1 md:border-s md:ps-5 md:first:border-s-0 md:first:ps-1" data-figure={f.key}>
                        <dd className="text-[22px] font-semibold leading-none tabular-nums text-foreground">{f.value}</dd>
                        <dt className="mt-1.5 text-[12px] text-muted">{f.label}</dt>
                    </div>
                ))}
            </dl>

            {summary.topCities.length > 0 && (
                <div className="mt-6 border-t border-[var(--card-border)] pt-5">
                    <h4 className="mb-3 text-left text-[13px] font-medium text-muted" dir={dir}>{t("reports.batch.topCities")}</h4>
                    <BarList
                        color="bg-[#4f63d8]"
                        rows={summary.topCities.map((c) => ({ key: c.city, label: c.city, value: c.count, shown: formatWhole(c.count) }))}
                    />
                </div>
            )}

            <div className="mt-6 border-t border-[var(--card-border)] pt-5">
                <h4 className="mb-1 text-left text-[13px] font-medium text-muted" dir={dir}>{t("reports.batch.recent")}</h4>
                <ul>
                    {batches.slice(0, RECENT_BATCHES).map((batch) => (
                        <li key={batch.id} className="flex items-center gap-4 border-b border-[var(--card-border)] py-3 last:border-b-0" data-batch-row>
                            <div className="min-w-0 flex-1 text-left">
                                <p className="flex items-baseline gap-2 text-[14px] font-medium text-foreground">
                                    <bdi className="truncate">{runTitle(batch, t, language)}</bdi>
                                    <span className="shrink-0 text-[12px] font-normal text-muted">{t(`reports.batch.status.${batch.status}`, batch.status)}</span>
                                </p>
                                <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[12px] text-muted">
                                    <bdi>{t("reports.batch.ordersCount", { count: batch.orderCount })}</bdi>
                                    <span aria-hidden="true">·</span>
                                    {/* Refund labels carry negative prices, so a run of mostly refunds sums below zero. */}
                                    <span>
                                        {formatIQD(batch.totalValue)}
                                        {batch.totalValue < 0 && <> {t("reports.batch.netOfRefunds")}</>}
                                    </span>
                                    <span aria-hidden="true">·</span>
                                    <span>{getOrderAge(batch.createdAt, language)}</span>
                                </p>
                            </div>
                            <div className="shrink-0 text-end">
                                <p className={`text-[17px] font-semibold tabular-nums ${rateColor(batch.deliveryRate)}`}>
                                    {batch.deliveryRate > 0 ? `${batch.deliveryRate.toFixed(0)}%` : "—"}
                                </p>
                                <p className="text-[11px] text-muted">{t("reports.common.delivered")}</p>
                            </div>
                        </li>
                    ))}
                </ul>
            </div>

            <p className="mt-4 border-t border-[var(--card-border)] pt-3 text-left text-[13px] text-foreground" dir={dir}>
                {t("reports.batch.avgLine", { count: summary.avgOrdersPerBatch.toFixed(1), value: formatIQD(summary.avgBatchValue) })}
            </p>
        </ReportCard>
    );
}
