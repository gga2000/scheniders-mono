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
}

/**
 * Lifetime sales of this product, one quiet line at the end of the jump bar
 * (what the old overview window showed). The margin sits by the price instead.
 */
export function ProductStatsStrip({ timesSold, totalRevenue, averageOrderValue }: ProductStatsStripProps) {
    const { t } = useLanguage();
    const { revealed } = useFinancialVisibility();
    const money = (n: number | undefined) => (n == null ? "--" : maskIQD(Math.round(n), revealed));

    const stats: { key: string; label: string; value: string }[] = [
        { key: "sold", label: t("products.ed.perf.totalSales"), value: timesSold == null ? "--" : formatCount(timesSold) },
        { key: "revenue", label: t("products.ed.perf.revenue"), value: money(totalRevenue) },
        { key: "aov", label: t("products.ed.perf.avgOrderValue"), value: money(averageOrderValue) },
    ];

    return (
        <div className="flex items-center gap-x-5 text-[13px] text-muted whitespace-nowrap" title={t("products.ed.perf.allTime")}>
            {stats.map((s) => (
                <div key={s.key} className="flex items-baseline gap-1.5">
                    <span>{s.label}</span>
                    <span className="font-semibold tabular-nums text-foreground">{s.value}</span>
                </div>
            ))}
            <RevealToggle />
        </div>
    );
}
