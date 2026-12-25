"use client";

import type { ReactNode } from "react";
import { TrendingUp } from "lucide-react";
import { useLanguage } from "@/hooks/use-language";
import type { DayBar, ResultGroup } from "@/lib/offers/offer-results";
import { cn } from "@/lib/utils";
import { CARD } from "../offers-ui";
import { DayBars } from "./day-bars";
import { MoneyFigure } from "./money-figure";
import { OutcomeBar } from "./outcome-bar";
import { OutcomeTiles } from "./outcome-tiles";

/**
 * Every order with an offer: what the shop keeps over the days they came
 * (delivered orders, for a member who may not see cost), how they ended, and
 * the best offer when there is more than one.
 */
export function ResultsHero({ group, bars, weekly, best }: { group: ResultGroup; bars: readonly DayBar[]; weekly: boolean; best: ReactNode }) {
    const { t } = useLanguage();
    return (
        <section
            className={cn("grid gap-4", best ? "lg:grid-cols-2 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)_minmax(0,1.1fr)]" : "lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]")}
            data-testid="offer-results-hero"
        >
            <div className="flex min-w-0 flex-col gap-4 rounded-[24px] bg-[#EFFF00] p-5 text-[#121212] ring-1 ring-inset ring-[#121212]/10">
                <p className="flex items-center gap-2 text-sm font-black">
                    <TrendingUp className="h-4 w-4" aria-hidden="true" />
                    <span dir="auto">{group.kept === null ? t("offers.res.arrived") : t("offers.res.kept")}</span>
                </p>
                <div className="flex flex-col gap-2">
                    <p className="text-[48px] font-black leading-none tracking-[-0.04em] tabular-nums" data-testid="offer-results-kept">
                        {group.kept === null ? group.delivered.toLocaleString("en-US") : <MoneyFigure amount={group.kept} plain />}
                    </p>
                    {group.kept !== null && (
                        <p className="flex flex-wrap gap-x-3 text-left text-xs font-semibold text-[#121212]/75">
                            <span dir="auto">{t("offers.res.keptHint")}</span>
                            {(group.cost_missing ?? 0) > 0 && (
                                <span dir="auto" className="font-bold text-[#121212]">
                                    {t("offers.res.noCost", { count: group.cost_missing ?? 0 })}
                                </span>
                            )}
                        </p>
                    )}
                </div>
                <div className="mt-auto">
                    <DayBars bars={bars} label={t(weekly ? "offers.res.perWeek" : "offers.res.perDay")} height={72} onYellow />
                </div>
            </div>
            <div className={cn(CARD, "flex min-w-0 flex-col gap-4 p-5")}>
                <p className="text-left text-sm font-black text-foreground" dir="auto">
                    {t("offers.res.howEnded")}
                </p>
                <OutcomeBar counts={group} className="h-4" />
                <OutcomeTiles counts={group} testIds />
            </div>
            {best && <div className="grid min-w-0 lg:col-span-2 xl:col-span-1">{best}</div>}
        </section>
    );
}
