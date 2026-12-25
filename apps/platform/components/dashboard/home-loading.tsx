"use client";

import { HILL_TONES } from "@scheniders/ui/hill-chart";
import { Skeleton } from "@scheniders/ui/skeletons";
import { balooArabic, balooDigits } from "@/app/fonts/baloo";
import { NUMBER_FACE } from "@/components/goals/number-face";
import { FirstLine } from "@/components/layout/first-line";
import { usePaintFirstText } from "@/hooks/use-first-text";
import { OVERVIEW_METRICS } from "@/lib/analytics/store-overview";
import { cn } from "@/lib/utils";
import { OVERVIEW_CARD_HEIGHT, OVERVIEW_GRID } from "./bento/store-overview-row";

/** Today's work, Home's first row (stats-grid.tsx): three slim outlines at its height. */
function TodaysWork() {
    return (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 md:gap-6">
            {[0, 1, 2].map((i) => (
                <Skeleton key={i} className="h-[70px] rounded-3xl" />
            ))}
        </div>
    );
}

/**
 * The goal box (components/goals), in the look the script names on it: the
 * question, today's goal, the month's, or the goal asleep. Its buttons come
 * with the page, and the month's words too. No look yet, or none to show: no box.
 */
function FirstGoalBox() {
    return (
        <div data-first="home" data-row={0} suppressHydrationWarning className={cn("group/goal hidden data-[filled=ask]:block data-[filled=band]:block data-[filled=month]:block data-[filled=rest]:block", balooArabic.variable, balooDigits.variable)}>
            <div className="hidden flex-wrap items-center gap-x-8 gap-y-4 rounded-3xl bg-[#e8cfa6] py-5 pl-7 pr-16 text-[#1d1715] group-data-[filled=ask]/goal:flex">
                <div className="min-w-[230px] flex-1">
                    <FirstLine field="title" dir="auto" className={cn("text-[30px] font-bold leading-tight", NUMBER_FACE)} />
                    <FirstLine field="note" dir="auto" className="text-[15px]" />
                </div>
                <div className="grid w-[min(100%,470px)] grid-cols-3 gap-3">
                    {[0, 1, 2].map((i) => (
                        <div key={i} className="grid justify-items-center gap-1 rounded-2xl bg-[#fffdf8] px-4 py-4">
                            <FirstLine field={`pick${i}`} className={cn("text-[40px] font-bold leading-none text-[#c9252f]", NUMBER_FACE)} />
                            <FirstLine field={`name${i}`} dir="auto" className="text-[13px] font-semibold" />
                        </div>
                    ))}
                </div>
                {/* The place of «رقم ثاني». */}
                <div className="h-11 w-[93px] rounded-full border-[1.5px] border-[#1d1715]/30" />
            </div>
            <div className="hidden overflow-hidden rounded-3xl text-white group-data-[filled=band]/goal:block" style={{ background: HILL_TONES.red.sky }}>
                <div className="flex items-start justify-between gap-8 px-8 pt-6">
                    <div className="min-w-0 pt-9">
                        <FirstLine field="title" dir="auto" className={cn("mt-1 text-[clamp(34px,3.4vw,52px)] font-bold leading-[1.15]", NUMBER_FACE)} />
                        <FirstLine field="note" dir="auto" className="mt-1 text-[15px] font-medium" />
                    </div>
                    <div className="grid size-[140px] shrink-0 place-content-center justify-items-center rounded-full border-[14px] border-white/25">
                        <FirstLine field="count" className={cn("text-[44px] font-bold leading-none", NUMBER_FACE)} />
                        <FirstLine field="of" dir="auto" className="mt-1 text-[14px] font-semibold" />
                    </div>
                </div>
                <div className="-mt-6 h-[215px]" />
            </div>
            <div className="hidden h-[355px] rounded-3xl px-8 pt-15 group-data-[filled=month]/goal:block" style={{ background: HILL_TONES.dusk.sky }}>
                <div className="mt-1 text-[clamp(34px,3.4vw,52px)] leading-[1.15]"><span className="inline-block h-[0.75em] w-72 rounded-2xl bg-white/15 align-middle" /></div>
            </div>
            <div className="hidden items-center gap-5 rounded-3xl px-7 py-5 text-white group-data-[filled=rest]/goal:flex" style={{ background: HILL_TONES.night.sky }}>
                <div className="size-14 shrink-0 rounded-full bg-white/10" />
                <div className="min-w-0 flex-1">
                    <FirstLine field="title" dir="auto" className={cn("text-[26px] font-bold leading-tight", NUMBER_FACE)} />
                    <FirstLine field="note" dir="auto" className="text-[15px] text-white/85" />
                </div>
            </div>
        </div>
    );
}

/** The store's six figures, each in its card's own place (bento/store-overview-row.tsx). */
function FirstFigures() {
    return (
        <div className={OVERVIEW_GRID}>
            {OVERVIEW_METRICS.map((metric, i) => (
                <div
                    key={metric}
                    data-first="home"
                    data-row={i + 1}
                    // The script marks an outline it has filled; React never sets that mark.
                    suppressHydrationWarning
                    className={cn("pastel-card relative min-w-0 overflow-hidden !p-5", OVERVIEW_CARD_HEIGHT)}
                >
                    <div className="space-y-3 in-data-filled:hidden">
                        <Skeleton className="h-4 w-28" />
                        <Skeleton className="h-7 w-20" />
                    </div>
                    <div className="hidden h-full flex-col justify-between gap-3 in-data-filled:flex">
                        {/* Only Arabic is drawn here: its name stands on the right of its period. */}
                        <div className="flex flex-row-reverse justify-end gap-1 text-[13px] font-medium tracking-[-0.01em] text-[var(--foreground-muted)]">
                            <FirstLine field="label" dir="auto" className="min-w-0" />
                            <span className="opacity-70">·</span>
                            <FirstLine field="period" dir="auto" className="shrink-0 opacity-70" />
                        </div>
                        {/* The line under the figure: how it compares, once the page is here. */}
                        <div className="pb-[26px]">
                            <FirstLine field="value" className="-mb-1.5 pb-1.5 text-[28px] font-semibold leading-none tracking-[-0.03em] text-foreground" />
                        </div>
                    </div>
                </div>
            ))}
        </div>
    );
}

/**
 * The whole Home page while its code and figures arrive: every part above the
 * fold in the place and at the size it will have, so the page fills in and
 * nothing already read moves.
 */
export function HomeLoading() {
    usePaintFirstText();
    return (
        <div className="min-h-screen bg-[var(--background)] p-6 md:p-8">
            <div className="mx-auto max-w-[1920px] space-y-6">
                <div className="flex flex-col items-start justify-between gap-4 lg:flex-row lg:items-center">
                    <div>
                        <Skeleton className="h-11 w-72 max-w-full" />
                        <Skeleton className="mt-2 h-7 w-44" />
                    </div>
                    {/* The eye, the period, the two small buttons and «طلب جديد». */}
                    <div className="flex flex-wrap items-center gap-3">
                        {["w-[78px]", "w-[273px]", "w-12", "w-12", "w-[145px]"].map((width, i) => <Skeleton key={i} className={cn("h-12 rounded-2xl", width)} />)}
                    </div>
                </div>
                <TodaysWork />
                <FirstGoalBox />
                <FirstFigures />
                <div className="pastel-card h-[130px] lg:h-[82px]" />
                <div className="pastel-card h-[152px]" />
            </div>
        </div>
    );
}
