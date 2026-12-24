"use client";

import { useLanguage, useTextDir } from "@/hooks/use-language";
import { RejectionReasonMetrics } from "@/lib/analytics/reports-calculations";
import { foldTail } from "@/lib/analytics/chart-categories";
import { formatWhole } from "@/components/finances/summary/money";
import { BarList } from "./bar-list";
import { ReportCard } from "./report-card";

interface RejectionBreakdownProps {
    data: RejectionReasonMetrics[];
}

/** The top reasons get a row each; the rest fold into one «other» row. */
const VISIBLE_REASONS = 5;

export function RejectionBreakdown({ data }: RejectionBreakdownProps) {
    const { t } = useLanguage();
    const dir = useTextDir();
    // The calculator keys a reason-less rejection as "Unknown".
    const reasonLabel = (reason: string | undefined) => (reason === "Unknown" ? t("reports.reason.unknown") : (reason ?? ""));
    const total = data.reduce((sum, d) => sum + d.count, 0);

    if (data.length === 0) {
        return (
            <ReportCard title={t("reports.rejection.title")} testId="reports-rejections">
                <p className="text-left text-[14px] font-semibold text-foreground" dir={dir}>{t("reports.rejection.none")}</p>
                <p className="mt-1 text-left text-[13px] text-muted" dir={dir}>{t("reports.rejection.noneDesc")}</p>
            </ReportCard>
        );
    }

    const rows = foldTail(data, VISIBLE_REASONS, (tail) => ({
        reason: t("reports.common.other"),
        count: tail.reduce((sum, r) => sum + r.count, 0),
        percentage: tail.reduce((sum, r) => sum + r.percentage, 0),
        topCity: undefined,
    }));
    const top = data[0];

    return (
        <ReportCard
            title={t("reports.rejection.title")}
            subtitle={<bdi>{t("reports.rejection.total", { n: total })}</bdi>}
            aside={
                <span className="shrink-0 text-right">
                    <span className="block text-[22px] font-semibold leading-none tabular-nums text-[#e1486a]">{formatWhole(total)}</span>
                    <span className="mt-1 block text-[12px] text-muted">{t("reports.rejection.rejections")}</span>
                </span>
            }
            testId="reports-rejections"
        >
            <BarList
                color="bg-[#e1486a]"
                rows={rows.map((r) => ({
                    key: r.reason,
                    label: reasonLabel(r.reason),
                    note: r.topCity,
                    value: r.count,
                    shown: formatWhole(r.count),
                    detail: `${r.percentage.toFixed(0)}%`,
                }))}
            />
            <div className="mt-4 border-t border-[var(--card-border)] pt-3 text-left" dir={dir}>
                <p className="text-[13px] font-semibold text-foreground"><bdi>{t("reports.rejection.topIssue", { reason: reasonLabel(top.reason) })}</bdi></p>
                <p className="mt-0.5 text-[13px] text-muted">
                    <bdi>{top.topCity
                        ? t("reports.rejection.topIssueCity", { pct: top.percentage.toFixed(0), city: top.topCity })
                        : t("reports.rejection.topIssueDesc", { pct: top.percentage.toFixed(0) })}</bdi>
                </p>
            </div>
        </ReportCard>
    );
}
