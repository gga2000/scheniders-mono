"use client";

import { ArrowLeftRight, RefreshCw, SlidersHorizontal } from "lucide-react";
import { cn } from "@/lib/utils";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { formatBaghdadDate } from "@/lib/customer-format";
import type { DayRange } from "@/lib/ads-report";
import { AdsDateButton } from "./ads-date-button";
import { BUTTON } from "./ads-ui";

interface AdsHeaderProps {
    range: DayRange;
    preset: string | null;
    onRangeChange: (range: DayRange, preset: string | null) => void;
    compare: boolean;
    onCompareChange: (on: boolean) => void;
    lastSyncedAt: string | null;
    /** True when the last sync failed: the dot turns amber. */
    syncProblem: boolean;
    syncing: boolean;
    /** Null hides the button (only shop admins may sync). */
    onSync: (() => void) | null;
    onOpenSettings: () => void;
    now: Date;
}

/** «محدّث قبل 3 دقايق», hours the same day, then the date. */
export function useSyncedLabel(lastSyncedAt: string | null, now: Date): string {
    const { t, language } = useLanguage();
    if (!lastSyncedAt) return t("adsPage.synced.never");
    const minutes = Math.floor((now.getTime() - new Date(lastSyncedAt).getTime()) / 60_000);
    if (minutes < 1) return t("adsPage.synced.now");
    if (minutes < 60) return t("adsPage.synced.minutes", { count: minutes });
    if (minutes < 24 * 60) return t("adsPage.synced.hours", { count: Math.floor(minutes / 60) });
    return t("adsPage.synced.date", { date: formatBaghdadDate(lastSyncedAt, language) });
}

export function AdsHeader(props: AdsHeaderProps) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const synced = useSyncedLabel(props.lastSyncedAt, props.now);
    return (
        <header className="flex flex-wrap items-end justify-between gap-4">
            <div>
                <h1 className="text-[30px] font-semibold leading-tight tracking-[-0.02em] text-foreground">{t("adsPage.title")}</h1>
                <p className="mt-1 text-left text-[14px] text-muted" dir={dir}>{t("adsPage.subtitle")}</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
                <span className={cn(BUTTON, "cursor-default text-muted hover:border-[var(--card-border)]")} data-testid="ads-synced">
                    <span
                        className={cn("size-2 rounded-full", props.syncing ? "animate-pulse bg-stone-400" : props.syncProblem ? "bg-amber-500" : "bg-emerald-500")}
                        aria-hidden="true"
                    />
                    {props.syncing ? t("adsPage.syncing") : synced}
                </span>
                <AdsDateButton range={props.range} preset={props.preset} onChange={props.onRangeChange} />
                <button
                    type="button"
                    onClick={() => props.onCompareChange(!props.compare)}
                    aria-pressed={props.compare}
                    title={t("adsPage.compare.hint")}
                    className={cn(BUTTON, props.compare && "border-stone-900 bg-stone-900 text-stone-50 hover:border-stone-900 dark:border-primary dark:bg-primary dark:text-primary-foreground")}
                    data-testid="ads-compare"
                >
                    <ArrowLeftRight className="size-4" aria-hidden="true" />
                    {t("adsPage.compare")}
                </button>
                {props.onSync && (
                    <button
                        type="button"
                        onClick={props.onSync}
                        disabled={props.syncing}
                        className={cn(BUTTON, "px-3")}
                        aria-label={t("adsPage.syncNow")}
                        title={t("adsPage.syncNow")}
                        data-testid="ads-sync"
                    >
                        <RefreshCw className={cn("size-4", props.syncing && "animate-spin")} aria-hidden="true" />
                    </button>
                )}
                <button
                    type="button"
                    onClick={props.onOpenSettings}
                    className={cn(BUTTON, "px-3")}
                    aria-label={t("adsPage.tab.link")}
                    title={t("adsPage.tab.link")}
                >
                    <SlidersHorizontal className="size-4" aria-hidden="true" />
                </button>
            </div>
        </header>
    );
}
