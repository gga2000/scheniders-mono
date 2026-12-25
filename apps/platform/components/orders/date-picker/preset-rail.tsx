"use client";

import { useLayoutEffect, useRef } from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";
import { useLanguage } from "@/hooks/use-language";
import {
    EXTRA_DATE_PRESETS,
    MAIN_DATE_PRESETS,
    formatDayNumbers,
    presetRange,
    type DatePreset,
} from "@/lib/orders/date-presets";
import { listOrdersIn, type OrderListDays } from "@/lib/orders/list-days";

interface PresetRailProps {
    today: string;
    weekStart: number;
    /** The pick the chosen days are, lit. */
    active: DatePreset | null;
    /**
     * The list's orders by (day placed, day scheduled) once loaded (expanded
     * picker only), and the first day they cover. A pick counts each order
     * once, even one on the list of two of its days.
     */
    listDays: OrderListDays | null;
    countsFrom: string;
    /** Counts are on their way: each pick shows a placeholder for its number. */
    countsLoading: boolean;
    wide: boolean;
    moreOpen: boolean;
    onToggleMore: () => void;
    onPick: (preset: DatePreset) => void;
}

/**
 * The quick picks down the picker's side, each with the days it covers and,
 * when the picker is expanded, its orders. The eight everyday picks always
 * show; the rest open under «المزيد». On a phone they are one row of names
 * above the month, which scrolls sideways.
 */
export function PresetRail({ today, weekStart, active, listDays, countsFrom, countsLoading, wide, moreOpen, onToggleMore, onPick }: PresetRailProps) {
    const { t } = useLanguage();
    const extrasShown = moreOpen;
    const railRef = useRef<HTMLElement>(null);
    const activeRef = useRef<HTMLButtonElement>(null);

    // The phone's row opens at the pick that is on, not at «اليوم». The rail
    // beside the month has nothing to scroll.
    useLayoutEffect(() => {
        const rail = railRef.current;
        const on = activeRef.current;
        if (rail && on) rail.scrollLeft = on.offsetLeft - (rail.clientWidth - on.offsetWidth) / 2;
    }, []);

    const row = (preset: DatePreset) => {
        const range = presetRange(preset, today, weekStart);
        const on = preset === active;
        const count = listDays !== null && range[0] >= countsFrom ? listOrdersIn(listDays, range) : null;
        return (
            <button
                key={preset}
                ref={on ? activeRef : undefined}
                type="button"
                onClick={() => onPick(preset)}
                className={cn(
                    "flex h-9 shrink-0 items-center gap-2 rounded-[11px] pl-[11px] pr-2.5 transition-colors max-sm:px-3",
                    on
                        ? "bg-neutral-900 text-white dark:bg-[var(--nav-accent)] dark:text-[var(--nav-accent-fg)]"
                        : "hover:bg-white dark:hover:bg-white/[0.06]",
                )}
            >
                <span
                    className={cn(
                        "mr-auto whitespace-nowrap font-mono text-[11.5px] [direction:ltr] [unicode-bidi:isolate] max-sm:hidden",
                        on ? "text-[var(--nav-accent)] dark:text-black/60" : "text-muted-foreground",
                    )}
                >
                    {formatDayNumbers(range, today)}
                </span>
                {wide && count !== null && (
                    <b
                        className={cn(
                            "rounded-full border px-[7px] py-px font-mono text-[11.5px] font-medium tabular-nums",
                            on ? "border-white/25 dark:border-black/20" : "border-black/[0.08] bg-white dark:border-white/10 dark:bg-white/[0.04]",
                        )}
                    >
                        {count.toLocaleString("en-US")}
                    </b>
                )}
                {wide && count === null && countsLoading && (
                    <span aria-hidden className="h-[18px] w-7 animate-pulse rounded-full bg-black/[0.06] dark:bg-white/10" />
                )}
                <span className="whitespace-nowrap text-sm font-medium">{t(`orders.dateLabel.${preset}`)}</span>
            </button>
        );
    };

    return (
        <aside
            ref={railRef}
            className={cn(
                "flex shrink-0 flex-col gap-px rounded-l-[22px] border-r border-black/[0.06] bg-[#F6F5F1] px-2.5 pb-2.5 pt-3.5 dark:border-white/[0.07] dark:bg-white/[0.03]",
                "scrollbar-hide max-sm:w-full max-sm:flex-row max-sm:gap-1 max-sm:overflow-x-auto max-sm:rounded-b-none max-sm:rounded-t-[22px] max-sm:border-b max-sm:border-r-0 max-sm:p-2",
                wide ? "w-[262px]" : "w-[232px]",
            )}
        >
            <p className="px-2.5 pb-2 text-right text-[11.5px] font-bold text-muted-foreground max-sm:hidden">{t("orders.datePicker.quick")}</p>
            {MAIN_DATE_PRESETS.map(row)}
            {extrasShown && (
                <>
                    <span aria-hidden className="mx-2 my-1.5 h-px shrink-0 bg-black/[0.07] dark:bg-white/[0.08] max-sm:hidden" />
                    {EXTRA_DATE_PRESETS.map(row)}
                </>
            )}
            <button
                type="button"
                onClick={onToggleMore}
                aria-expanded={extrasShown}
                className="mt-1 flex h-[34px] shrink-0 items-center justify-end gap-1.5 rounded-[11px] px-[11px] text-[13px] font-semibold text-muted-foreground transition-colors hover:bg-white hover:text-foreground dark:hover:bg-white/[0.06] max-sm:mt-0 max-sm:h-9"
            >
                {t(extrasShown ? "orders.datePicker.less" : "orders.datePicker.more")}
                <ChevronDown className={cn("h-4 w-4 transition-transform duration-200 motion-reduce:transition-none", extrasShown && "rotate-180")} />
            </button>
        </aside>
    );
}
