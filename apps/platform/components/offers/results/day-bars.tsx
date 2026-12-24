"use client";

import { useLanguage } from "@/hooks/use-language";
import { shortDay } from "@/lib/offers/offer-dates";
import type { DayBar } from "@/lib/offers/offer-results";
import { cn } from "@/lib/utils";

/** Orders over the period, one bar a day (or a week). Hover reads a bar. */
export function DayBars({ bars, label, height = 72 }: { bars: readonly DayBar[]; label: string; height?: number }) {
    const { t } = useLanguage();
    const top = Math.max(1, ...bars.map((b) => b.orders));
    const span = (b: DayBar) => (b.from === b.to ? shortDay(b.from) : `${shortDay(b.from)} – ${shortDay(b.to)}`);
    const first = bars[0];
    const last = bars[bars.length - 1];
    // A year ends on the day and month it began: say the year instead of the day.
    const overYears = first && last && first.from.slice(0, 4) !== last.to.slice(0, 4);
    const edge = (day: string) => (overYears ? `${Number(day.slice(5, 7))}/${day.slice(0, 4)}` : shortDay(day));
    return (
        <figure className="flex min-w-0 flex-col gap-2">
            <figcaption className="flex items-baseline justify-between gap-3">
                <span className="min-w-0 truncate text-left text-xs font-semibold text-muted" dir="auto">
                    {label}
                </span>
                <span className="shrink-0 text-[11px] font-semibold tabular-nums text-muted" dir="auto">
                    {t("offers.res.nOrders", { n: bars.reduce((n, b) => n + b.orders, 0).toLocaleString("en-US") })}
                </span>
            </figcaption>
            <div className="flex items-end gap-[2px] border-b border-[var(--card-border)]" style={{ height }}>
                {bars.map((b, i) => (
                    <div key={b.from} className="group relative flex h-full min-w-0 flex-1 items-end justify-center">
                        <span
                            className={cn("w-full max-w-[14px] rounded-t-[4px]", b.orders > 0 ? "bg-[var(--ink)] group-hover:opacity-70 dark:bg-[#EFFF00]" : "bg-transparent")}
                            style={{ height: b.orders > 0 ? `max(4px, ${(b.orders / top) * 100}%)` : 0 }}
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
                <div className="flex justify-between text-[11px] font-semibold tabular-nums text-muted" aria-hidden="true">
                    <span>{edge(first.from)}</span>
                    <span>{edge(last.to)}</span>
                </div>
            )}
        </figure>
    );
}
