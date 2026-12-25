"use client";

import type { CSSProperties } from "react";
import { cn } from "@/lib/utils";
import { monthCells, type DayRange, type MonthRef } from "@/lib/orders/date-presets";

interface MonthGridProps {
    month: MonthRef;
    weekStart: number;
    today: string;
    /** One letter per weekday, starting on `weekStart`. */
    weekdays: readonly string[];
    /** The days lit; `preview` while the merchant is still choosing the other end. */
    range: DayRange | null;
    preview: boolean;
    /** Orders per day for the bars under the days, or null for none. */
    counts: Readonly<Record<string, number>> | null;
    /** The first day `counts` covers: earlier days get no bar rather than an empty one. */
    countsFrom: string;
    /** The last day `counts` covers: a later day with orders postponed to it gets a bar, up to here. */
    countsTo: string;
    /** The busiest day on screen, which gets the longest bar. */
    max: number;
    onPick: (day: string) => void;
    onApplyDay: (day: string) => void;
    onHover: (day: string, cell: HTMLElement) => void;
}

const BAND = "bg-[color-mix(in_srgb,var(--nav-accent)_30%,transparent)] dark:bg-[color-mix(in_srgb,var(--nav-accent)_14%,transparent)]";
const BAND_PREVIEW = "bg-[color-mix(in_srgb,var(--nav-accent)_15%,transparent)] dark:bg-[color-mix(in_srgb,var(--nav-accent)_7%,transparent)]";

/**
 * One month of the orders date picker: the chosen days as one band with the
 * two ends filled in the accent, today ringed, Fridays and days still to come
 * softer. With `counts`, a short bar under each past day grows with its orders;
 * a day still to come gets one only when orders are postponed to it.
 */
export function MonthGrid({ month, weekStart, today, weekdays, range, preview, counts, countsFrom, countsTo, max, onPick, onApplyDay, onHover }: MonthGridProps) {
    const cells = monthCells(month, weekStart);
    const friday = (5 - weekStart + 7) % 7;
    const bars = counts !== null;

    return (
        <div>
            <div className="grid grid-cols-[repeat(7,44px)] max-sm:grid-cols-7">
                {weekdays.map((letter, i) => (
                    <span key={i} className={cn("pb-2 pt-1 text-center text-xs font-semibold text-muted-foreground", i === friday && "opacity-50")}>
                        {letter}
                    </span>
                ))}
            </div>
            <div className="grid grid-cols-[repeat(7,44px)] max-sm:grid-cols-7">
                {cells.map((day, i) => {
                    if (!day) return <span key={`blank-${i}`} aria-hidden />;
                    const col = i % 7;
                    const rowStart = col === 0 || day.endsWith("-01");
                    const rowEnd = col === 6 || i === cells.length - 1;
                    const inRange = range !== null && day >= range[0] && day <= range[1];
                    const isStart = inRange && day === range[0];
                    const isEnd = inRange && day === range[1];
                    const end = isStart || isEnd;
                    const showBand = inRange && !(isStart && isEnd) && !(isStart && rowEnd) && !(isEnd && rowStart);
                    const band: CSSProperties = {
                        left: isStart ? "50%" : rowStart ? 4 : 0,
                        right: isEnd ? "50%" : rowEnd ? 4 : 0,
                    };
                    const future = day > today;
                    const n = counts?.[day] ?? 0;
                    return (
                        <button
                            key={day}
                            type="button"
                            data-day={day}
                            aria-pressed={end}
                            onClick={() => onPick(day)}
                            onDoubleClick={() => onApplyDay(day)}
                            onMouseEnter={(e) => onHover(day, e.currentTarget)}
                            className={cn("group relative grid place-items-center", bars ? "h-12" : "h-[42px]")}
                        >
                            {showBand && (
                                <span
                                    aria-hidden
                                    style={band}
                                    className={cn(
                                        "absolute",
                                        bars ? "inset-y-[3px]" : "inset-y-1",
                                        preview ? BAND_PREVIEW : BAND,
                                        rowStart && !isStart && "rounded-l-xl",
                                        rowEnd && !isEnd && "rounded-r-xl",
                                    )}
                                />
                            )}
                            <span
                                className={cn(
                                    "relative z-[1] grid place-items-center rounded-xl text-sm font-medium tabular-nums transition-colors duration-150",
                                    bars ? "-mt-2 size-[34px]" : "size-9",
                                    end && !(preview && isEnd && !isStart)
                                        && "bg-[var(--nav-accent)] font-semibold text-[var(--nav-accent-fg)] shadow-[inset_0_0_0_1px_rgba(90,100,0,0.28)] dark:shadow-none",
                                    end && preview && isEnd && !isStart
                                        && "bg-[color-mix(in_srgb,var(--nav-accent)_55%,transparent)] text-[var(--nav-accent-fg)]",
                                    !end && inRange && "group-hover:bg-[color-mix(in_srgb,var(--nav-accent)_45%,transparent)]",
                                    !end && !inRange && "group-hover:bg-black/[0.05] dark:group-hover:bg-white/[0.08]",
                                    !end && col === friday && "text-muted-foreground",
                                    !end && future && "text-muted-foreground/50",
                                    day === today && "font-bold ring-[1.5px] ring-inset",
                                    day === today && (end ? "ring-[var(--nav-accent-fg)]" : "ring-foreground"),
                                )}
                            >
                                {Number(day.slice(8))}
                            </span>
                            {bars && day >= countsFrom && day <= countsTo && (
                                n > 0 ? (
                                    <span
                                        aria-hidden
                                        data-count-bar
                                        className="absolute bottom-[7px] left-1/2 z-[1] h-[3px] -translate-x-1/2 rounded-full bg-[var(--nav-accent-deep)] dark:bg-[var(--nav-accent)]"
                                        style={{ width: Math.round(4 + 18 * n / max), opacity: 0.45 + 0.55 * n / max }}
                                    />
                                ) : !future && (
                                    <span aria-hidden className="absolute bottom-[7px] left-1/2 z-[1] size-[3px] -translate-x-1/2 rounded-full bg-black/10 dark:bg-white/15" />
                                )
                            )}
                        </button>
                    );
                })}
            </div>
        </div>
    );
}
