"use client";

import { useLanguage } from "@/hooks/use-language";
import { useFinancialVisibility } from "@/components/providers/financial-visibility-provider";
import { RevealToggle } from "@/components/ui/reveal-toggle";
import { formatCount, maskIQD } from "@/lib/utils";

interface ProductStatsStripProps {
    /** Undefined means not known (not zero): shown as "--", never as 0 sold. */
    timesSold?: number;
    totalRevenue?: number;
    averageOrderValue?: number;
    /** Only for members who see cost; null hides the figure. */
    profitMargin?: number | null;
}

/** Lifetime sales of this product in one thin line (what the old overview window showed). */
export function ProductStatsStrip({ timesSold, totalRevenue, averageOrderValue, profitMargin = null }: ProductStatsStripProps) {
    const { t } = useLanguage();
    const { revealed } = useFinancialVisibility();
    const money = (n: number | undefined) => (n == null ? "--" : maskIQD(Math.round(n), revealed));

    const stats: { key: string; label: string; value: string }[] = [
        { key: "sold", label: t("products.ed.perf.totalSales"), value: timesSold == null ? "--" : formatCount(timesSold) },
        { key: "revenue", label: t("products.ed.perf.revenue"), value: money(totalRevenue) },
        { key: "aov", label: t("products.ed.perf.avgOrderValue"), value: money(averageOrderValue) },
        ...(profitMargin != null ? [{ key: "margin", label: t("products.ed.perf.profitMargin"), value: `${profitMargin.toFixed(1)}%` }] : []),
    ];

    return (
        <div className="flex flex-wrap items-center gap-x-8 gap-y-2 rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] px-6 py-3">
            {stats.map((s) => (
                <div key={s.key} className="flex items-baseline gap-2">
                    <span className="text-xs text-muted">{s.label}</span>
                    <span className="text-base font-semibold tabular-nums text-foreground">{s.value}</span>
                </div>
            ))}
            <div className="ms-auto flex items-center gap-2 text-xs text-muted">
                <RevealToggle />
                <span>{t("products.ed.perf.allTime")}</span>
            </div>
        </div>
    );
}
