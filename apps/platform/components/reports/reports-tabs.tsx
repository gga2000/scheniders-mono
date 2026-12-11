"use client";

import { Layers, LayoutDashboard, Megaphone, PhoneCall, Truck, Users, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { useLanguage } from "@/hooks/use-language";
import { PlanTabLock } from "@/components/plans/plan-gate";

export const REPORTS_TABS = ["summary", "calls", "delivery", "sources", "team", "batches"] as const;
export type ReportsTab = (typeof REPORTS_TABS)[number];

export function isReportsTab(value: string | null | undefined): value is ReportsTab {
    return REPORTS_TABS.some((tab) => tab === value);
}

const ICONS: Record<ReportsTab, LucideIcon> = {
    summary: LayoutDashboard,
    calls: PhoneCall,
    delivery: Truck,
    sources: Megaphone,
    team: Users,
    batches: Layers,
};

interface ReportsTabsProps {
    active: ReportsTab;
    onChange: (tab: ReportsTab) => void;
}

/** The page's tabs, as the Finances pills: one topic per tab, the summary first. */
export function ReportsTabs({ active, onChange }: ReportsTabsProps) {
    const { t } = useLanguage();
    return (
        <div role="tablist" aria-label={t("reports.tabs.label")} className="flex flex-wrap items-center gap-1.5">
            {REPORTS_TABS.map((tab) => {
                const Icon = ICONS[tab];
                const selected = tab === active;
                return (
                    <button
                        key={tab}
                        type="button"
                        role="tab"
                        aria-selected={selected}
                        onClick={() => onChange(tab)}
                        data-testid={`reports-tab-${tab}`}
                        className={cn(
                            "flex items-center gap-2 whitespace-nowrap rounded-full border px-4 py-2 text-[13.5px] font-medium transition-colors",
                            selected
                                ? "border-transparent bg-stone-900 text-stone-50 dark:bg-[#dcfb3a] dark:text-stone-900"
                                : "border-[var(--card-border)] bg-[var(--card-bg)] text-muted hover:border-stone-400 hover:text-foreground",
                        )}
                    >
                        <Icon className="size-4" aria-hidden="true" />
                        {t(`reports.tab.${tab}`)}
                        {tab !== "summary" && <PlanTabLock feature="reports.full" />}
                    </button>
                );
            })}
        </div>
    );
}
