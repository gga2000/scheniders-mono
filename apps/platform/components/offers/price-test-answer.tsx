"use client";

import { Flag } from "lucide-react";
import type { PriceTestAnalysis } from "@scheniders/shared";
import { useLanguage } from "@/hooks/use-language";
import { baghdadDay, shortDay } from "@/lib/offers/offer-dates";
import { cn, formatCount, formatIQD } from "@/lib/utils";
import { CARD } from "./offers-ui";

interface Props {
    analysis: PriceTestAnalysis;
    /** What the product sells at today; null when the product is gone. */
    priceNow: number | null;
    stoppedAt: string;
}

/**
 * A finished price test's answer, first thing on the page: the price the
 * merchant kept, the orders each price brought from the same number of
 * visitors, and the day the test ended.
 */
export function PriceTestAnswer({ analysis, priceNow, stoppedAt }: Props) {
    const { t } = useLanguage();
    const kept = analysis.arms.find((arm) => arm.price === priceNow);
    const others = analysis.arms.filter((arm) => arm !== kept);
    const top = Math.max(...analysis.arms.map((arm) => arm.ordersPer100));
    // "2x the orders of the other price" only means something against one other price.
    const other = kept && others.length === 1 && others[0].ordersPer100 > 0 ? others[0] : null;
    const change = kept && other ? Math.round((kept.ordersPer100 / other.ordersPer100 - 1) * 100) : 0;

    return (
        <section className={cn(CARD, "grid gap-8 p-6 md:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] md:p-8")} data-testid="price-test-answer">
            <div className="flex flex-col items-start gap-4">
                <span className="grid h-12 w-12 place-items-center rounded-2xl bg-[#EFFF00] text-[#121212] ring-1 ring-[#121212]/10" aria-hidden="true">
                    <Flag className="h-5 w-5" />
                </span>
                {priceNow !== null && (
                    <div>
                        <p className="text-left text-sm font-semibold text-muted" dir="auto">
                            {t(kept ? "priceTest.answer.kept" : "priceTest.answer.now")}
                        </p>
                        <p className="text-5xl font-black tabular-nums tracking-[-0.03em] text-foreground" data-testid="price-test-answer-price">
                            {formatIQD(priceNow)}
                        </p>
                    </div>
                )}
                <p className="text-left text-sm text-muted" dir="auto">
                    {t("priceTest.answer.ended", { day: shortDay(baghdadDay(Date.parse(stoppedAt))), days: Math.floor(analysis.days) })}
                </p>
            </div>

            <div className="flex flex-col justify-center gap-5">
                <h2 className="text-left text-xl font-bold text-foreground" dir="auto" data-testid="price-test-answer-change">
                    {other && change !== 0
                        ? t(change > 0 ? "priceTest.answer.more" : "priceTest.answer.fewer", { pct: Math.abs(change), price: formatIQD(other.price) })
                        : t("priceTest.answer.orders")}
                </h2>
                <ul className="flex flex-col gap-4">
                    {analysis.arms.map((arm) => (
                        <li key={arm.id} className="flex flex-col gap-1.5">
                            <div className="flex items-baseline justify-between gap-3">
                                <span className={cn("tabular-nums text-foreground", arm === kept ? "text-lg font-black" : "text-lg font-semibold")}>{formatIQD(arm.price)}</span>
                                <span className="text-left text-sm tabular-nums text-muted" dir="auto">
                                    {t("priceTest.answer.arm", { orders: formatCount(arm.orders), rate: arm.ordersPer100.toFixed(1) })}
                                </span>
                            </div>
                            <div className="h-3 overflow-hidden rounded-full bg-[var(--card-border)]/60">
                                <div
                                    className={cn("h-full rounded-full", arm === kept ? "bg-[#EFFF00] ring-1 ring-inset ring-[#121212]/15" : "bg-[var(--foreground)]/25")}
                                    style={{ width: `${top > 0 ? (arm.ordersPer100 / top) * 100 : 0}%` }}
                                />
                            </div>
                        </li>
                    ))}
                </ul>
            </div>
        </section>
    );
}
