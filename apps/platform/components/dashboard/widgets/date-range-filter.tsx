"use client";

import { DateRangeKey } from "@/lib/analytics/dashboard-calculations";
import { useLanguage } from "@/hooks/use-language";
import { usePlanFeature } from "@/hooks/use-plan-feature";
import { useUpgradeStore } from "@/store/use-upgrade-store";
import { PlanTabLock } from "@/components/plans/plan-gate";

interface DateRangeFilterProps {
    value: DateRangeKey;
    onChange: (range: DateRangeKey) => void;
}

/** The periods past the last 7 days, which Start does not open (analytics.history). */
export const OLDER_RANGES: readonly DateRangeKey[] = ["30d", "all"];

export function DateRangeFilter({ value, onChange }: DateRangeFilterProps) {
    const { t } = useLanguage();
    const history = usePlanFeature("analytics.history");
    const showUpgrade = useUpgradeStore((s) => s.show);

    const OPTIONS: { label: string; value: DateRangeKey }[] = [
        { label: t("dashboard.dateRange.today"), value: "today" },
        { label: t("dashboard.dateRange.7d"), value: "7d" },
        { label: t("dashboard.dateRange.30d"), value: "30d" },
        { label: t("dashboard.dateRange.all"), value: "all" },
    ];

    return (
        <div data-slide-pick="" className="flex items-center gap-1.5 bg-[var(--card-bg)] border border-[var(--card-border)] rounded-2xl p-1.5 shadow-sm [--pick-bg:var(--pastel-yellow)] [--pick-radius:12px] [--pick-shadow:var(--pick-soft)]">
            {OPTIONS.map((opt) => {
                const locked = !history.allowed && OLDER_RANGES.includes(opt.value);
                return (
                    <button
                        key={opt.value}
                        type="button"
                        aria-pressed={value === opt.value}
                        onClick={() => (locked ? showUpgrade("analytics.history") : onChange(opt.value))}
                        className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-sm font-semibold transition-all ${
                            value === opt.value
                                ? "bg-[var(--pastel-yellow)] text-amber-900 shadow-sm"
                                : "text-[var(--foreground-subtle)] hover:bg-[var(--background)] hover:text-foreground"
                        }`}
                    >
                        <bdi>{opt.label}</bdi>
                        {locked && <PlanTabLock feature="analytics.history" />}
                    </button>
                );
            })}
        </div>
    );
}
