"use client";

import { TrendingUp } from "lucide-react";
import { useLanguage } from "@/hooks/use-language";
import { OUTCOMES, type DayBar, type ResultGroup } from "@/lib/offers/offer-results";
import { cn } from "@/lib/utils";
import { CARD } from "../offers-ui";
import { DayBars } from "./day-bars";
import { MoneyFigure } from "./money-figure";
import { OutcomeBar } from "./outcome-bar";
import { OUTCOME_LOOK } from "./outcome-look";

/**
 * Every order with an offer, as one big coupon: the stub says what the shop
 * keeps (delivered orders, for a member who may not see cost), the rest how
 * the orders ended and when they came.
 */
export function ResultsHero({ group, bars, weekly }: { group: ResultGroup; bars: readonly DayBar[]; weekly: boolean }) {
    const { t } = useLanguage();
    return (
        <section className={cn(CARD, "relative grid overflow-hidden shadow-[0_18px_40px_-34px_rgba(30,30,30,0.55)] lg:grid-cols-[minmax(280px,25%)_minmax(0,1fr)]")} data-testid="offer-results-hero">
            <div className="flex flex-col justify-between gap-5 bg-[#EFFF00] p-6 text-[#121212]">
                <div className="flex items-center gap-3">
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[#121212]/[0.08]" aria-hidden="true">
                        <TrendingUp className="h-4 w-4" />
                    </span>
                    <p className="text-left text-base font-black" dir="auto">
                        {group.kept === null ? t("offers.res.arrived") : t("offers.res.kept")}
                    </p>
                </div>
                <p className="text-[46px] font-black leading-none tracking-[-0.04em]" data-testid="offer-results-kept">
                    {group.kept === null ? group.delivered.toLocaleString("en-US") : <MoneyFigure amount={group.kept} plain />}
                </p>
                <div className="flex flex-col gap-1 text-left text-xs font-semibold text-[#121212]/70">
                    <p dir="auto">{t("offers.res.fromOrders", { n: group.orders.toLocaleString("en-US") })}</p>
                    {group.kept !== null && <p dir="auto">{t("offers.res.keptHint")}</p>}
                    {(group.cost_missing ?? 0) > 0 && (
                        <p dir="auto" className="text-[#121212]">
                            {t("offers.res.noCost", { n: group.cost_missing ?? 0 })}
                        </p>
                    )}
                </div>
            </div>
            <div className="grid min-w-0 gap-8 border-l-2 border-dashed border-[var(--card-border)] p-6 xl:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
                <div className="flex min-w-0 flex-col gap-4">
                    <p className="text-left text-xs font-semibold text-muted" dir="auto">
                        {t("offers.res.howEnded")}
                    </p>
                    <OutcomeBar counts={group} className="h-6" />
                    <dl className="mt-auto grid grid-cols-4 gap-3">
                        {OUTCOMES.map((o) => {
                            const Icon = OUTCOME_LOOK[o].icon;
                            return (
                                <div key={o} className="flex min-w-0 flex-col gap-1.5">
                                    <dt className={cn("flex items-center gap-1.5 text-xs font-bold", OUTCOME_LOOK[o].ink)}>
                                        <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                                        <span className="truncate">{t(`offers.res.o.${o}`)}</span>
                                    </dt>
                                    <dd className="text-[34px] font-black leading-none tracking-[-0.03em] tabular-nums text-foreground" data-testid={`offer-results-${o}`}>
                                        {group[o].toLocaleString("en-US")}
                                    </dd>
                                </div>
                            );
                        })}
                    </dl>
                </div>
                <DayBars bars={bars} label={t(weekly ? "offers.res.perWeek" : "offers.res.perDay")} height={96} />
            </div>
        </section>
    );
}
