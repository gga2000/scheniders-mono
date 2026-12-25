"use client";

import { useLanguage } from "@/hooks/use-language";
import { shortDay } from "@/lib/offers/offer-dates";
import type { DayBar } from "@/lib/offers/offer-results";
import { cn } from "@/lib/utils";

/** Orders over the period, one bar a day (or a week), a dot for an empty one. Hover reads a bar. */
export function DayBars({ bars, label, height = 72, onYellow = false }: { bars: readonly DayBar[]; label: string; height?: number; onYellow?: boolean }) {
    const { t } = useLanguage();
    const top = Math.max(1, ...bars.map((b) => b.orders));
    const span = (b: DayBar) => (b.from === b.to ? shortDay(b.from) : `${shortDay(b.from)} – ${shortDay(b.to)}`);
    const first = bars[0];
    const last = bars[bars.length - 1];
    // A year ends on the day and month it began: say the year instead of the day.
    const overYears = first && last && first.from.slice(0, 4) !== last.to.slice(0, 4);
    const edge = (day: string) => (overYears ? `${Number(day.slice(5, 7))}/${day.slice(0, 4)}` : shortDay(day));
    const quiet = onYellow ? "text-[#121212]/75" : "text-muted";
    return (
        <figure className="flex min-w-0 flex-col gap-2">
            <figcaption className="flex items-baseline justify-between gap-3">
                <span className={cn("min-w-0 truncate text-left text-xs font-semibold", quiet)} dir="auto">
                    {label}
                </span>
                <span className={cn("shrink-0 text-xs font-bold tabular-nums", onYellow ? "text-[#121212]" : "text-foreground")} dir="auto">
                    {t("offers.res.nOrders", { n: bars.reduce((n, b) => n + b.orders, 0).toLocaleString("en-US") })}
                </span>
            </figcaption>
            <div className="flex items-end gap-[2px]" style={{ height }}>
                {bars.map((b, i) => (
                    <div key={b.from} className="group relative flex h-full min-w-0 flex-1 items-end justify-center">
                        <span
                            className={cn(
                                "w-full max-w-[14px]",
                                onYellow ? "bg-[#121212]" : "bg-[var(--ink)] dark:bg-[#EFFF00]",
                                b.orders > 0 ? "rounded-t-[4px] group-hover:opacity-70" : "rounded-full opacity-20",
                            )}
                            style={{ height: b.orders > 0 ? `max(6px, ${(b.orders / top) * 100}%)` : 3 }}
                        />
                        <span
                            className={cn(
                                "pointer-events-none absolute bottom-full z-10 mb-1 hidden whitespace-nowrap rounded-lg bg-[var(--ink)] px-2 py-1 text-[11px] font-semibold text-white group-hover:block dark:bg-white dark:text-[#121212]",
                                i < bars.length / 3 ? "left-0" : i > (bars.length * 2) / 3 && "right-0",
                            )}
                        >
                            <bdi className="tabular-nums">{span(b)}</bdi> · <bdi>{t("offers.res.nOrders", { n: b.orders.toLocaleString("en-US") })}</bdi>
                        </span>
                    </div>
                ))}
            </div>
            {first && last && (
                <div className={cn("flex justify-between text-[11px] font-semibold tabular-nums", quiet)} aria-hidden="true">
                    <span>{edge(first.from)}</span>
                    <span>{edge(last.to)}</span>
                </div>
            )}
        </figure>
    );
}
