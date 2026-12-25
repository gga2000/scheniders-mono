"use client";

import { useState } from "react";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { TimeAnalysisMetrics } from "@/lib/analytics/reports-calculations";
import { formatWhole } from "@/components/finances/summary/money";
import { cn } from "@/lib/utils";
import { BarList } from "./bar-list";
import { ReportCard } from "./report-card";

interface TimeAnalysisProps {
    data: TimeAnalysisMetrics;
}

type View = "hourly" | "daily" | "processing";

const VIEWS: { id: View; labelKey: string }[] = [
    { id: "hourly", labelKey: "reports.time.byHour" },
    { id: "daily", labelKey: "reports.time.byDay" },
    { id: "processing", labelKey: "reports.time.processing" },
];

/** A label under every third hour is enough to read the day off the bars. */
const HOUR_LABEL_EVERY = 3;

export function TimeAnalysis({ data }: TimeAnalysisProps) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const [view, setView] = useState<View>("hourly");

    const peakHour = data.hourlyDistribution.reduce((max, curr) => (curr.count > max.count ? curr : max), { hour: 0, count: 0 });
    const maxHour = Math.max(1, peakHour.count);
    const bestDay = data.dailyDistribution.reduce((max, curr) => (curr.count > max.count ? curr : max), { day: "", count: 0, dayIndex: 0 });

    return (
        <ReportCard title={t("reports.time.title")} subtitle={t("reports.time.subtitle")} testId="reports-time">
            <div role="tablist" className="mb-5 flex flex-wrap items-center gap-1.5">
                {VIEWS.map((v) => (
                    <button
                        key={v.id}
                        type="button"
                        role="tab"
                        aria-selected={view === v.id}
                        onClick={() => setView(v.id)}
                        className={cn(
                            "whitespace-nowrap rounded-full border px-3.5 py-1.5 text-[13px] font-medium transition-colors",
                            view === v.id
                                ? "border-transparent bg-stone-900 text-stone-50 dark:bg-primary dark:text-primary-foreground"
                                : "border-[var(--card-border)] bg-[var(--card-bg)] text-muted hover:border-stone-400 hover:text-foreground",
                        )}
                    >
                        {t(v.labelKey)}
                    </button>
                ))}
            </div>

            {view === "hourly" && (
                <div>
                    <div className="flex h-40 items-end gap-[3px]" role="img" aria-label={t("reports.time.byHour")}>
                        {data.hourlyDistribution.map((h) => (
                            <span
                                key={h.hour}
                                title={`${h.hour}:00 · ${formatWhole(h.count)}`}
                                className={cn("flex-1 rounded-t-[3px]", peakHour.count > 0 && h.hour === peakHour.hour ? "bg-stone-900 dark:bg-[#dcfb3a]" : "bg-stone-300 dark:bg-stone-600")}
                                style={{ height: `${Math.max(3, (h.count / maxHour) * 100)}%` }}
                            />
                        ))}
                    </div>
                    <div className="mt-1.5 flex gap-[3px] text-[11px] text-muted tabular-nums" aria-hidden="true">
                        {data.hourlyDistribution.map((h) => (
                            <span key={h.hour} className="flex-1 text-center">{h.hour % HOUR_LABEL_EVERY === 0 ? h.hour : ""}</span>
                        ))}
                    </div>
                    {peakHour.count > 0 && (
                        <p className="mt-4 border-t border-[var(--card-border)] pt-3 text-left text-[13px] text-foreground" dir={dir}>
                            <span className="font-semibold"><bdi>{t("reports.time.peak", { hour: peakHour.hour })}</bdi></span>
                            {" · "}
                            <bdi className="text-muted">{t("reports.time.received", { count: peakHour.count })}</bdi>
                        </p>
                    )}
                </div>
            )}

            {view === "daily" && (
                <BarList
                    color="bg-[#4f63d8]"
                    rows={data.dailyDistribution.map((d) => ({
                        key: d.day,
                        label: t(`reports.time.day.${d.day}`, d.day),
                        note: d.count > 0 && d.day === bestDay.day ? t("reports.time.best") : undefined,
                        value: d.count,
                        shown: formatWhole(d.count),
                        highlight: d.count > 0 && d.day === bestDay.day,
                    }))}
                />
            )}

            {view === "processing" && (
                <BarList
                    color="bg-[#0e9aa7]"
                    rows={data.processingTimeDistribution.map((d, i) => ({
                        key: d.bucket,
                        label: t(`reports.time.bucket.${d.bucket}`, d.bucket),
                        note: i === 0 && d.count > 0 ? t("reports.time.fastest") : undefined,
                        value: d.count,
                        shown: formatWhole(d.count),
                    }))}
                />
            )}
        </ReportCard>
    );
}
