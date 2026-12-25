"use client";

import type { ReactNode } from "react";
import { Eye, ShoppingBag, Wallet, type LucideIcon } from "lucide-react";
import { useLanguage } from "@/hooks/use-language";
import { OUTCOMES, type ResultCounts } from "@/lib/offers/offer-results";
import { cn } from "@/lib/utils";
import { CARD } from "../offers-ui";
import { MoneyFigure } from "../results/money-figure";
import { OutcomeBar } from "../results/outcome-bar";
import { OUTCOME_LOOK } from "../results/outcome-look";

export interface CodesTotal extends ResultCounts {
    sales: number;
    visits: number;
}

/** What all the codes brought, on one card. Its bar also names the colours
 *  that every line of the table below uses. */
export function CodesSummary({ total }: { total: CodesTotal }) {
    const { t } = useLanguage();
    return (
        <section className={cn(CARD, "@container p-6")} data-testid="offer-codes-summary">
            <div className="grid grid-cols-3 gap-y-6 @[1040px]:grid-cols-[minmax(max-content,1.35fr)_minmax(max-content,0.8fr)_minmax(max-content,0.8fr)_minmax(0,2.2fr)]">
                <Figure icon={Wallet} label={t("offers.cd.f.sales")} className="pr-6">
                    <MoneyFigure amount={total.sales} plain className="text-[40px]" />
                </Figure>
                <Figure icon={Eye} label={t("offers.cd.f.visits")} className="border-l border-[var(--card-border)] px-6">
                    {total.visits.toLocaleString("en-US")}
                </Figure>
                <Figure icon={ShoppingBag} label={t("offers.cd.f.orders")} className="border-l border-[var(--card-border)] px-6">
                    {total.orders.toLocaleString("en-US")}
                </Figure>
                <div className="col-span-3 flex flex-col justify-between gap-4 @[1040px]:col-span-1 @[1040px]:border-l @[1040px]:border-[var(--card-border)] @[1040px]:pl-6">
                    <OutcomeBar counts={total} className="h-3" />
                    <dl className="grid grid-cols-4 gap-3">
                        {OUTCOMES.map((o) => {
                            const { icon: Icon, ink } = OUTCOME_LOOK[o];
                            return (
                                <div key={o} className="flex flex-col gap-0.5">
                                    <dt className={cn("flex items-center gap-1.5 whitespace-nowrap text-xs font-bold", ink)}>
                                        <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                                        {t(`offers.res.o.${o}`)}
                                    </dt>
                                    <dd className="text-left text-xl font-black tabular-nums text-foreground">{total[o].toLocaleString("en-US")}</dd>
                                </div>
                            );
                        })}
                    </dl>
                </div>
            </div>
        </section>
    );
}

function Figure({ icon: Icon, label, className, children }: { icon: LucideIcon; label: string; className?: string; children: ReactNode }) {
    return (
        <div className={cn("flex min-w-0 flex-col justify-between gap-3", className)}>
            <span className="flex items-center gap-2 whitespace-nowrap text-sm font-bold text-muted">
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                {label}
            </span>
            <span className="text-left text-[32px] font-black leading-none tracking-[-0.03em] tabular-nums text-foreground">{children}</span>
        </div>
    );
}
