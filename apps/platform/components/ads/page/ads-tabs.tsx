"use client";

import { Image as ImageIcon, LayoutDashboard, Link2, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { useLanguage } from "@/hooks/use-language";

export const ADS_TABS = ["summary", "ads", "link"] as const;
export type AdsTab = (typeof ADS_TABS)[number];

export function isAdsTab(value: string | null | undefined): value is AdsTab {
    return ADS_TABS.some((tab) => tab === value);
}

const ICONS: Record<AdsTab, LucideIcon> = { summary: LayoutDashboard, ads: ImageIcon, link: Link2 };

interface AdsTabsProps {
    active: AdsTab;
    onChange: (tab: AdsTab) => void;
    /** Shown beside «الإعلانات»; null while unknown. */
    adCount: number | null;
}

/** The page's three tabs, as pills (the Finances tabs' look). */
export function AdsTabs({ active, onChange, adCount }: AdsTabsProps) {
    const { t } = useLanguage();
    return (
        <div role="tablist" className="flex flex-wrap items-center gap-1.5">
            {ADS_TABS.map((tab) => {
                const Icon = ICONS[tab];
                const selected = tab === active;
                return (
                    <button
                        key={tab}
                        type="button"
                        role="tab"
                        aria-selected={selected}
                        onClick={() => onChange(tab)}
                        data-testid={`ads-tab-${tab}`}
                        className={cn(
                            "flex items-center gap-2 whitespace-nowrap rounded-full border px-4 py-2 text-[13.5px] font-medium transition-colors",
                            selected
                                ? "border-transparent bg-stone-900 text-stone-50 dark:bg-[#dcfb3a] dark:text-stone-900"
                                : "border-[var(--card-border)] bg-[var(--card-bg)] text-muted hover:border-stone-400 hover:text-foreground",
                        )}
                    >
                        <Icon className="size-4" aria-hidden="true" />
                        {t(`adsPage.tab.${tab}`)}
                        {tab === "ads" && adCount !== null && adCount > 0 && (
                            <span className={cn("tabular-nums", selected ? "opacity-70" : "text-muted")}>{adCount}</span>
                        )}
                    </button>
                );
            })}
        </div>
    );
}
