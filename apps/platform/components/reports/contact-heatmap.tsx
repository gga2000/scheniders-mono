"use client";

import { useLanguage, useTextDir } from "@/hooks/use-language";
import { ContactAttemptMetrics } from "@/lib/analytics/reports-calculations";
import { formatWhole } from "@/components/finances/summary/money";
import { BarList } from "./bar-list";
import { ReportCard } from "./report-card";

interface ContactHeatmapProps {
    data: ContactAttemptMetrics[];
}

/** A claim like "X converts best" needs a real comparison: enough orders, and a strict winner. */
const MIN_ORDERS_FOR_INSIGHT = 10;

export function ContactHeatmap({ data }: ContactHeatmapProps) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const totalCount = data.reduce((sum, d) => sum + d.count, 0);
    const populated = data.filter((d) => d.count > 0);
    const ranked = [...populated].sort((a, b) => b.confirmationRate - a.confirmationRate);
    const best = populated.length > 1 && totalCount >= MIN_ORDERS_FOR_INSIGHT
        && ranked[0] && ranked[1] && ranked[0].confirmationRate > ranked[1].confirmationRate
        ? ranked[0]
        : null;

    return (
        <ReportCard
            title={t("reports.contact.title")}
            subtitle={t("reports.contact.subtitle")}
            aside={
                <span className="shrink-0 text-right">
                    <span className="block text-[22px] font-semibold leading-none tabular-nums text-foreground">{formatWhole(totalCount)}</span>
                    <span className="mt-1 block text-[12px] text-muted">{t("reports.contact.orders")}</span>
                </span>
            }
            testId="reports-contact"
        >
            <BarList
                color="bg-[#4f63d8]"
                rows={data.map((d) => ({
                    key: String(d.attempts),
                    label: t(`reports.contact.bucket.${d.attempts}`, d.label),
                    note: `${t("reports.contact.conv")} ${d.confirmationRate.toFixed(0)}%`,
                    value: d.count,
                    shown: formatWhole(d.count),
                }))}
            />
            {best && (
                <p className="mt-4 border-t border-[var(--card-border)] pt-3 text-left text-[13px] text-foreground" dir={dir} data-contact-insight>
                    <bdi>{t("reports.contact.insight", { label: t(`reports.contact.bucket.${best.attempts}`, best.label), pct: best.confirmationRate.toFixed(0) })}</bdi>
                </p>
            )}
        </ReportCard>
    );
}
