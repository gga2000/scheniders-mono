"use client";

import { useState } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
import { useLanguage } from "@/hooks/use-language";
import { CityPerformanceMetrics } from "@/lib/analytics/reports-calculations";
import { formatWhole } from "@/components/finances/summary/money";
import { cn } from "@/lib/utils";
import { durationText } from "./summary/duration";
import { ReportCard } from "./report-card";

interface CityPerformanceProps {
    data: CityPerformanceMetrics[];
}

type SortKey = Exclude<keyof CityPerformanceMetrics, "city" | "trend" | "noResponse">;
type SortDir = "asc" | "desc";

/** How many cities show before «show more»: the busiest ones. */
const VISIBLE_CITIES = 8;
const GOOD_RATE = 85;
const OK_RATE = 70;

function rateColor(rate: number | null): string {
    if (rate === null) return "text-muted";
    if (rate >= GOOD_RATE) return "text-[#13a06a]";
    if (rate >= OK_RATE) return "text-amber-600 dark:text-amber-400";
    return "text-[#e1486a]";
}

function SortHeader({ label, column, sortKey, sortDir, onSort }: {
    label: string;
    column: SortKey;
    sortKey: SortKey;
    sortDir: SortDir;
    onSort: (column: SortKey) => void;
}) {
    const active = sortKey === column;
    return (
        <th scope="col" className="px-4 py-3 text-left font-medium" aria-sort={active ? (sortDir === "desc" ? "descending" : "ascending") : "none"}>
            <button type="button" onClick={() => onSort(column)} className={cn("flex items-center gap-1 transition-colors hover:text-foreground", active && "text-foreground")}>
                {label}
                {active && (sortDir === "desc" ? <ChevronDown className="size-3" aria-hidden="true" /> : <ChevronUp className="size-3" aria-hidden="true" />)}
            </button>
        </th>
    );
}

export function CityPerformance({ data }: CityPerformanceProps) {
    const { t } = useLanguage();
    const [sortKey, setSortKey] = useState<SortKey>("totalOrders");
    const [sortDir, setSortDir] = useState<SortDir>("desc");
    const [showAll, setShowAll] = useState(false);

    const handleSort = (column: SortKey) => {
        if (sortKey === column) {
            setSortDir(sortDir === "asc" ? "desc" : "asc");
        } else {
            setSortKey(column);
            setSortDir("desc");
        }
    };

    const sorted = [...data].sort((a, b) => {
        const aVal = a[sortKey];
        const bVal = b[sortKey];
        // A city with no answer yet has no rate: it sorts last either way.
        if (aVal === null || bVal === null) return aVal === bVal ? 0 : aVal === null ? 1 : -1;
        return sortDir === "asc" ? aVal - bVal : bVal - aVal;
    });
    const rows = showAll ? sorted : sorted.slice(0, VISIBLE_CITIES);

    return (
        <ReportCard title={t("reports.city.title")} subtitle={t("reports.city.subtitle")} testId="reports-cities">
            <div className="overflow-x-auto rounded-2xl border border-[var(--card-border)]">
                <table className="w-full text-[13px]">
                    <thead className="text-[12px] text-muted">
                        <tr>
                            <th scope="col" className="px-4 py-3 text-left font-medium">{t("reports.city.col.city")}</th>
                            <SortHeader label={t("reports.common.ordersCap")} column="totalOrders" sortKey={sortKey} sortDir={sortDir} onSort={handleSort} />
                            <SortHeader label={t("reports.common.delivered")} column="delivered" sortKey={sortKey} sortDir={sortDir} onSort={handleSort} />
                            <SortHeader label={t("reports.common.rejected")} column="rejected" sortKey={sortKey} sortDir={sortDir} onSort={handleSort} />
                            <SortHeader label={t("reports.city.col.rate")} column="deliveryRate" sortKey={sortKey} sortDir={sortDir} onSort={handleSort} />
                            <SortHeader label={t("reports.city.col.days")} column="avgDeliveryDays" sortKey={sortKey} sortDir={sortDir} onSort={handleSort} />
                        </tr>
                    </thead>
                    <tbody>
                        {rows.map((city) => (
                            <tr key={city.city} className="border-t border-[var(--card-border)]" data-city-row>
                                <td className="px-4 py-3 font-medium text-foreground">{city.city}</td>
                                <td className="px-4 py-3 font-semibold tabular-nums text-foreground">{formatWhole(city.totalOrders)}</td>
                                <td className="px-4 py-3 tabular-nums text-foreground">{formatWhole(city.delivered)}</td>
                                <td className="px-4 py-3 tabular-nums text-muted">{formatWhole(city.rejected)}</td>
                                <td className={cn("px-4 py-3 font-semibold tabular-nums", rateColor(city.deliveryRate))}>
                                    {city.deliveryRate === null ? "—" : `${city.deliveryRate.toFixed(0)}%`}
                                </td>
                                <td className="px-4 py-3 text-muted">
                                    {city.avgDeliveryDays > 0 ? <bdi>{durationText(city.avgDeliveryDays * 24, t)}</bdi> : "—"}
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>

            {data.length > VISIBLE_CITIES && (
                <button
                    type="button"
                    onClick={() => setShowAll(!showAll)}
                    className="mt-3 flex w-full items-center justify-center gap-1 rounded-xl py-2 text-[13px] font-medium text-muted transition-colors hover:text-foreground"
                >
                    {showAll
                        ? <>{t("reports.city.showLess")} <ChevronUp className="size-4" aria-hidden="true" /></>
                        : <>{t("reports.city.showMore", { n: data.length })} <ChevronDown className="size-4" aria-hidden="true" /></>}
                </button>
            )}
        </ReportCard>
    );
}
