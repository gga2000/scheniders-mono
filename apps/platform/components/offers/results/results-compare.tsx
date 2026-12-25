"use client";

import { ArrowDown, ArrowUp, PackageCheck, ShoppingBag, Undo2, Wallet, type LucideIcon } from "lucide-react";
import { useLanguage } from "@/hooks/use-language";
import { FEW_FINISHED, compared, type ComparedGroup, type ResultGroup } from "@/lib/offers/offer-results";
import { cn } from "@/lib/utils";
import { CARD } from "../offers-ui";
import { MoneyFigure } from "./money-figure";

interface Measure {
    key: "average" | "delivered" | "returned" | "kept";
    icon: LucideIcon;
    of: (g: ComparedGroup) => number | null;
    money: boolean;
    /** Fewer is better: orders that came back. */
    lowIsGood?: boolean;
}

const MEASURES: Measure[] = [
    { key: "average", icon: ShoppingBag, of: (g) => g.averageOrder, money: true },
    { key: "delivered", icon: PackageCheck, of: (g) => g.deliveredPer100, money: false },
    { key: "returned", icon: Undo2, of: (g) => g.returnedPer100, money: false, lowIsGood: true },
    { key: "kept", icon: Wallet, of: (g) => g.keptPerOrder, money: true },
];

/** How far the offer orders sit from the others: a percent for money, a plain count out of 100. */
function gapOf(m: Measure, a: number | null, b: number | null): number | null {
    if (a === null || b === null) return null;
    if (!m.money) return Math.round(a) - Math.round(b);
    return b > 0 ? Math.round(((a - b) / b) * 100) : null;
}

/** Orders with an offer beside the store's orders without one. It shows the
 *  two and their gap, and claims no cause. The gap is coloured good or bad
 *  only once enough orders finished to trust it. */
export function ResultsCompare({ groups, seesCost }: { groups: { with: ResultGroup; without: ResultGroup }; seesCost: boolean }) {
    const { t } = useLanguage();
    const sides = [
        { key: "with", g: compared(groups.with), strong: true },
        { key: "without", g: compared(groups.without), strong: false },
    ] as const;
    const few = sides[0].g.finished < FEW_FINISHED;
    const settled = sides.every((s) => s.g.finished >= FEW_FINISHED);
    const measures = MEASURES.filter((m) => m.key !== "kept" || seesCost);
    return (
        <section className="flex flex-col gap-3" data-testid="offer-results-compare">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <h2 className="text-left text-xl font-black tracking-[-0.02em] text-foreground">{t("offers.res.compare")}</h2>
                {few && (
                    <span className="rounded-full bg-[#EFFF00] px-3 py-1 text-xs font-bold text-[#121212]" dir="auto" data-testid="offer-results-few">
                        {t("offers.res.unsettled", { n: sides[0].g.finished })}
                    </span>
                )}
            </div>
            <div className={cn(CARD, "grid gap-px overflow-hidden bg-[var(--card-border)] md:grid-cols-2", measures.length === 4 ? "xl:grid-cols-4" : "xl:grid-cols-3")}>
                {measures.map((m) => {
                    const values = sides.map((s) => m.of(s.g));
                    const top = m.money ? Math.max(1, ...values.map((v) => Math.abs(v ?? 0))) : 100;
                    const gap = gapOf(m, values[0], values[1]);
                    const good = gap !== null && gap > 0 !== (m.lowIsGood ?? false);
                    const Icon = m.icon;
                    const Arrow = (gap ?? 0) > 0 ? ArrowUp : ArrowDown;
                    return (
                        <div key={m.key} className="flex min-w-0 flex-col gap-4 bg-[var(--card-bg)] p-5" data-testid={`offer-results-c-${m.key}`}>
                            <h3 className="flex min-w-0 items-center gap-2 text-sm font-bold text-foreground">
                                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                                <span className="min-w-0 truncate" dir="auto">
                                    {t(`offers.res.c.${m.key}`)}
                                </span>
                            </h3>
                            <div className="flex items-center justify-between gap-2">
                                <span className="text-[32px] font-black leading-none tracking-[-0.03em] tabular-nums text-foreground">
                                    <Figure value={values[0]} money={m.money} />
                                </span>
                                {gap !== null && gap !== 0 && (
                                    <span
                                        className={cn(
                                            "inline-flex items-center gap-0.5 rounded-full px-2.5 py-1 text-sm font-black tabular-nums",
                                            !settled && "bg-[var(--background-soft)] text-foreground",
                                            settled && good && "bg-[#0E9F6E]/10 text-[#0B7D57] dark:text-[#34D399]",
                                            settled && !good && "bg-[#E5243B]/[0.08] text-[#C81E32] dark:text-[#F87171]",
                                        )}
                                        data-testid={`offer-results-gap-${m.key}`}
                                    >
                                        <Arrow className="h-3.5 w-3.5" aria-hidden="true" />
                                        {Math.abs(gap).toLocaleString("en-US")}
                                        {m.money && "%"}
                                    </span>
                                )}
                            </div>
                            <div className="flex flex-col gap-2.5">
                                {sides.map((s, i) => (
                                    <div key={s.key} className="grid grid-cols-[64px_minmax(0,1fr)_52px] items-center gap-3 text-xs font-bold">
                                        <span className={cn("text-left", s.strong ? "text-foreground" : "text-muted")}>{t(`offers.res.${s.key}`)}</span>
                                        <span className="h-2.5 overflow-hidden rounded-full bg-[var(--background-soft)]" aria-hidden="true">
                                            <span
                                                className={cn("block h-full rounded-full", s.strong ? "bg-[var(--ink)] dark:bg-[#EFFF00]" : "bg-[#B9B4AA] dark:bg-[#6B6B6B]")}
                                                style={{ width: `${(Math.max(0, values[i] ?? 0) / top) * 100}%` }}
                                            />
                                        </span>
                                        {/* The offer side's figure is the big one above its bar. */}
                                        <span className="text-right text-sm tabular-nums text-muted">
                                            {!s.strong && <Figure value={values[i]} money={false} />}
                                        </span>
                                    </div>
                                ))}
                            </div>
                        </div>
                    );
                })}
            </div>
        </section>
    );
}

function Figure({ value, money }: { value: number | null; money: boolean }) {
    if (value === null) return "—";
    return money ? <MoneyFigure amount={value} /> : Math.round(value).toLocaleString("en-US");
}
