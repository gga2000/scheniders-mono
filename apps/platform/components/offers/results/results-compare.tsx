"use client";

import type { ReactNode } from "react";
import { PackageCheck, ShoppingBag, Undo2, Wallet } from "lucide-react";
import { useLanguage } from "@/hooks/use-language";
import { FEW_FINISHED, compared, type ComparedGroup, type ResultGroup } from "@/lib/offers/offer-results";
import { cn } from "@/lib/utils";
import { CARD } from "../offers-ui";
import { MoneyFigure } from "./money-figure";

interface Measure {
    key: "average" | "delivered" | "returned" | "kept";
    icon: ReactNode;
    of: (g: ComparedGroup) => number | null;
    money: boolean;
}

const MEASURES: Measure[] = [
    { key: "average", icon: <ShoppingBag aria-hidden="true" />, of: (g) => g.averageOrder, money: true },
    { key: "delivered", icon: <PackageCheck aria-hidden="true" />, of: (g) => g.deliveredPer100, money: false },
    { key: "returned", icon: <Undo2 aria-hidden="true" />, of: (g) => g.returnedPer100, money: false },
    { key: "kept", icon: <Wallet aria-hidden="true" />, of: (g) => g.keptPerOrder, money: true },
];

/** Orders with an offer beside the store's orders without one, one measure
 *  a card. It shows the two side by side and claims no cause. */
export function ResultsCompare({ groups, seesCost }: { groups: { with: ResultGroup; without: ResultGroup }; seesCost: boolean }) {
    const { t } = useLanguage();
    const sides = [
        { key: "with", g: compared(groups.with), strong: true },
        { key: "without", g: compared(groups.without), strong: false },
    ] as const;
    const few = sides[0].g.finished < FEW_FINISHED;
    const measures = MEASURES.filter((m) => m.key !== "kept" || seesCost);
    return (
        <section className="flex flex-col gap-3" data-testid="offer-results-compare">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <h2 className="text-left text-xl font-black tracking-[-0.02em] text-foreground">{t("offers.res.compare")}</h2>
                <span className="text-xs font-semibold text-muted">{t("offers.res.compareHint")}</span>
                {few && (
                    <span className="rounded-full bg-[#EFFF00] px-2.5 py-1 text-[11px] font-bold text-[#121212]" data-testid="offer-results-few">
                        {t("offers.res.unsettled", { n: sides[0].g.finished })}
                    </span>
                )}
            </div>
            <div className={cn("grid gap-4 md:grid-cols-2", measures.length === 4 ? "xl:grid-cols-4" : "xl:grid-cols-3")}>
                {measures.map((m) => {
                    const top = Math.max(1, ...sides.map((s) => Math.abs(m.of(s.g) ?? 0)));
                    return (
                        <div key={m.key} className={cn(CARD, "flex min-w-0 flex-col gap-4 p-5")} data-testid={`offer-results-c-${m.key}`}>
                            <div className="flex items-center gap-3">
                                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[var(--background-soft)] text-foreground [&_svg]:h-4 [&_svg]:w-4">{m.icon}</span>
                                <h3 className="min-w-0 text-left text-xs font-semibold leading-5 text-muted" dir="auto">
                                    {t(`offers.res.c.${m.key}`)}
                                </h3>
                            </div>
                            {sides.map((s) => {
                                const v = m.of(s.g);
                                return (
                                    <div key={s.key} className="flex flex-col gap-1.5">
                                        <div className="flex items-baseline justify-between gap-2">
                                            <span className={cn("text-xs font-semibold", s.strong ? "text-foreground" : "text-muted")}>{t(`offers.res.${s.key}`)}</span>
                                            <span className={cn("font-black leading-none tracking-[-0.02em] tabular-nums", s.strong ? "text-[24px] text-foreground" : "text-[18px] text-muted")}>
                                                {v === null ? "—" : m.money ? <MoneyFigure amount={v} /> : Math.round(v).toLocaleString("en-US")}
                                            </span>
                                        </div>
                                        <span className="h-2 overflow-hidden rounded-full bg-[var(--background-soft)]" aria-hidden="true">
                                            <span
                                                className={cn("block h-full rounded-full", s.strong ? "bg-[var(--ink)] dark:bg-[#EFFF00]" : "bg-[#B9B4AA] dark:bg-[#6B6B6B]")}
                                                style={{ width: `${(Math.max(0, v ?? 0) / (m.money ? top : 100)) * 100}%` }}
                                            />
                                        </span>
                                    </div>
                                );
                            })}
                        </div>
                    );
                })}
            </div>
        </section>
    );
}
