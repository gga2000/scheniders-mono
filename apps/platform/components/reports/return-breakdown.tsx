"use client";

import { useLanguage, useTextDir } from "@/hooks/use-language";
import { NO_RETURN_REASON, ReturnAnalyticsMetrics } from "@/lib/analytics/reports-calculations";
import { foldTail } from "@/lib/analytics/chart-categories";
import { formatWhole } from "@/components/finances/summary/money";
import { formatIQD } from "@/lib/utils";
import { BarList } from "./bar-list";
import { ReportCard } from "./report-card";

interface ReturnBreakdownProps {
    data: ReturnAnalyticsMetrics;
}

/** The top reasons get a row each; the rest fold into one «other» row. */
const VISIBLE_REASONS = 5;

export function ReturnBreakdown({ data }: ReturnBreakdownProps) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const { totalReturns, totalReturnValue, returnRate, returnsByReason } = data;

    if (totalReturns === 0) {
        return (
            <ReportCard title={t("reports.returns.title")} testId="reports-returns">
                <p className="text-left text-[14px] font-semibold text-foreground" dir={dir}>{t("reports.returns.none")}</p>
                <p className="mt-1 text-left text-[13px] text-muted" dir={dir}>{t("reports.returns.noneDesc")}</p>
            </ReportCard>
        );
    }

    // Returns whose notes record no reason are named as such, never ranked as if
    // "unspecified" were a reason customers gave.
    const named = returnsByReason.map((r) => (r.reason === NO_RETURN_REASON ? { ...r, reason: t("reports.returns.noReason") } : r));
    const topRecorded = returnsByReason.find((r) => r.reason !== NO_RETURN_REASON);
    const insight = topRecorded
        ? {
            title: t("reports.returns.topReason", { reason: topRecorded.reason }),
            detail: topRecorded.topCity
                ? t("reports.returns.topReasonCity", { pct: topRecorded.percentage.toFixed(0), city: topRecorded.topCity })
                : t("reports.returns.topReasonDesc", { pct: topRecorded.percentage.toFixed(0) }),
        }
        : {
            title: t("reports.returns.noReasonsTitle"),
            detail: returnsByReason[0]?.topCity ? t("reports.returns.noReasonsCity", { city: returnsByReason[0].topCity }) : null,
        };

    const rows = foldTail(named, VISIBLE_REASONS, (tail) => ({
        reason: t("reports.common.other"),
        count: tail.reduce((sum, r) => sum + r.count, 0),
        percentage: tail.reduce((sum, r) => sum + r.percentage, 0),
        totalAmount: tail.reduce((sum, r) => sum + r.totalAmount, 0),
        avgAmount: 0,
        topCity: undefined,
    }));

    return (
        <ReportCard
            title={t("reports.returns.title")}
            subtitle={<bdi>{t("reports.returns.summary", { n: totalReturns, count: totalReturns, amount: formatIQD(totalReturnValue) })}</bdi>}
            aside={
                <span className="shrink-0 text-[15px] font-semibold tabular-nums text-[#e1486a]" title={t("reports.returns.rateHint")} data-return-rate>
                    <bdi>{t("reports.returns.rate", { pct: returnRate.toFixed(1) })}</bdi>
                </span>
            }
            testId="reports-returns"
        >
            <BarList
                color="bg-[#e1486a]"
                rows={rows.map((r) => ({
                    key: r.reason,
                    label: r.reason,
                    note: r.topCity,
                    value: r.count,
                    shown: formatWhole(r.count),
                    detail: `${r.percentage.toFixed(0)}%`,
                }))}
            />
            <div className="mt-4 border-t border-[var(--card-border)] pt-3 text-left" dir={dir}>
                <p className="text-[13px] font-semibold text-foreground" data-return-insight><bdi>{insight.title}</bdi></p>
                {insight.detail && <p className="mt-0.5 text-[13px] text-muted"><bdi>{insight.detail}</bdi></p>}
            </div>
        </ReportCard>
    );
}
