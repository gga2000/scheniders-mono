"use client";

import { PageSkeleton, Skeleton } from "@scheniders/ui/skeletons";
import { FirstLine } from "@/components/layout/first-line";
import { usePaintFirstText } from "@/hooks/use-first-text";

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
 * The four figure outlines while Home opens. They hold the store's first four
 * figures (lib/boot/first-page.ts) as soon as they are read: the script's mark
 * on a card swaps its grey bars for the text, at the bars' own height.
 */
function FirstFigures() {
    return (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {[0, 1, 2, 3].map((i) => (
                <div
                    key={i}
                    data-first="home"
                    // The script marks an outline it has filled; React never sets that mark.
                    suppressHydrationWarning
                    className="bg-[var(--card-bg)] rounded-2xl border border-[var(--card-border)] p-6"
                >
                    <div className="space-y-3 in-data-filled:hidden">
                        <div className="flex items-center justify-between">
                            <Skeleton className="h-4 w-20" />
                            <Skeleton className="h-8 w-8 rounded-lg" />
                        </div>
                        <Skeleton className="h-8 w-32" />
                        <Skeleton className="h-3 w-24" />
                    </div>
                    <div className="hidden h-[100px] flex-col justify-between in-data-filled:flex">
                        <FirstLine field="label" dir="auto" className="text-[13px] font-medium text-[var(--foreground-muted)]" />
                        <FirstLine field="value" className="pb-1.5 text-[28px] font-semibold leading-none tracking-[-0.03em] text-foreground" />
                    </div>
                </div>
            ))}
        </div>
    );
}

/** The whole Home page while its code and figures arrive. */
export function HomeLoading() {
    usePaintFirstText();
    return (
        <div className="min-h-screen bg-[var(--background)]">
            <PageSkeleton
                stats={
                    <>
                        <TodaysWork />
                        <FirstFigures />
                    </>
                }
            />
        </div>
    );
}
