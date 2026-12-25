"use client";

import { useState } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { HILL_TONES, HillChart } from "@scheniders/ui/hill-chart";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { dayNameWords, monthWords } from "@/lib/goals/day-words";
import { monthParts, type MonthPart, type ShopRecords } from "@/lib/goals/records";
import { monthStart, shiftMonth, type MonthRef } from "@/lib/orders/date-presets";
import { cn } from "@/lib/utils";
import { NUMBER_FACE } from "./number-face";

const { sky, hill } = HILL_TONES.red;
const STEP = "grid size-9 place-items-center rounded-full bg-white/15 hover:bg-white/25 focus-visible:outline-2 focus-visible:outline-white disabled:opacity-35 disabled:hover:bg-white/15";

/** One month as one hill in a few points, the highest in gold. Every point opens the orders of its days. */
export function MonthHill({ records, onOpen }: { records: ShopRecords; onOpen: () => void }) {
    const { t, language } = useLanguage();
    const dir = useTextDir();
    const today = records.until;
    const [month, setMonth] = useState<MonthRef>(() => ({ year: Number(today.slice(0, 4)), month: Number(today.slice(5, 7)) - 1 }));
    const { parts, best, orders } = monthParts(records, month);
    const first = monthStart(month);
    const step = (months: number) => setMonth((shown) => shiftMonth(shown, months));
    const partWords = ({ from, to }: MonthPart) =>
        from === to ? dayNameWords(language, from) : t("records.fromTo", { from: Number(from.slice(8)), to: Number(to.slice(8)) });

    return (
        <section
            data-testid="month-hill"
            aria-label={monthWords(language, first, today)}
            className="flex min-w-0 flex-col overflow-hidden rounded-3xl text-white"
            style={{ background: `linear-gradient(to top, ${hill} 12px, ${sky} 12px)` }}
        >
            <div className="flex items-start justify-between gap-4 px-6 pt-5">
                <div className="flex min-w-0 items-end gap-4" aria-live="polite">
                    <span className={cn("text-[84px] font-bold leading-[0.9]", NUMBER_FACE)}>{orders.toLocaleString("en-US")}</span>
                    <div dir={dir} className="min-w-0 pb-1 text-left">
                        <h3 className={cn("text-[28px] font-bold leading-tight", NUMBER_FACE)}>{monthWords(language, first, today)}</h3>
                        <p className="text-[15px] font-medium leading-snug">
                            {best
                                ? t("records.monthBest", { day: dayNameWords(language, best.day), orders: t("records.monthOrders", { count: best.orders }) })
                                : t("records.monthOrders", { count: 0 })}
                        </p>
                    </div>
                </div>
                <div className="flex shrink-0 gap-2">
                    <button type="button" onClick={() => step(-1)} disabled={first <= records.from} aria-label={t("records.earlier")} title={t("records.earlier")} className={STEP}>
                        <ChevronLeft className="size-5" aria-hidden="true" />
                    </button>
                    <button type="button" onClick={() => step(1)} disabled={first.slice(0, 7) >= today.slice(0, 7)} aria-label={t("records.later")} title={t("records.later")} className={STEP}>
                        <ChevronRight className="size-5" aria-hidden="true" />
                    </button>
                </div>
            </div>
            <HillChart
                key={first}
                points={parts.map((part) => ({ value: part.orders, label: partWords(part) }))}
                label={monthWords(language, first, today)}
                highlight={best ? parts.findIndex((part) => part.orders === Math.max(...parts.map((p) => p.orders))) : undefined}
                places={parts.length}
                className="mt-8 min-h-[320px] flex-1"
            >
                <div className="absolute inset-0 grid auto-cols-fr grid-flow-col">
                    {parts.map((part) => (
                        <Link
                            key={part.from}
                            href={`/orders?from=${part.from}&to=${part.to}`}
                            onClick={onOpen}
                            aria-label={`${partWords(part)}، ${t("records.monthOrders", { count: part.orders })}`}
                            className="focus-visible:bg-white/20 focus-visible:outline-none"
                        />
                    ))}
                </div>
            </HillChart>
        </section>
    );
}
