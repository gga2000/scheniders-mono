"use client";

import { useState, type ReactNode } from "react";
import { ArrowDown, ChevronRight } from "lucide-react";
import { useLanguage } from "@/hooks/use-language";
import { OUTCOMES, sortRows, tabsOf, type ResultRow, type ResultSort, type ResultTab } from "@/lib/offers/offer-results";
import { cn } from "@/lib/utils";
import { CARD, Pill } from "../offers-ui";
import { LiveMark } from "./live-mark";
import { MoneyFigure } from "./money-figure";
import { OutcomeBar } from "./outcome-bar";
import { OUTCOME_LOOK } from "./outcome-look";
import type { ResultFace } from "./use-result-face";

const CELL = "px-2.5 py-4 align-middle xl:px-4";
/** An iPad held upright has no room for the discount: it is in the side window. */
const WIDE_ONLY = "max-lg:hidden";

/** Every offer, add-on and code on one line each. A line opens its orders. */
export function ResultsTable({ rows, bestKey, faceOf, seesCost, onOpen }: { rows: readonly ResultRow[]; bestKey: string | null; faceOf: (row: ResultRow) => ResultFace; seesCost: boolean; onOpen: (row: ResultRow) => void }) {
    const { t } = useLanguage();
    const [picked, setPicked] = useState<ResultTab | null>(null);
    const [sort, setSort] = useState<ResultSort>(seesCost ? "kept" : "orders");
    const tabs = tabsOf(rows);
    // A period without the picked kind falls back to everything.
    const tab = picked && tabs.includes(picked) ? picked : null;
    const shown = sortRows(tab ? rows.filter((r) => r.tab === tab) : rows, sort);
    // Add-ons take nothing off: a table of only those has no discount to show.
    const anySaved = rows.some((r) => r.saved !== null);
    const topKept = Math.max(1, ...rows.map((r) => Math.abs(r.kept ?? 0)));

    const head = (key: ResultSort, label: string, className?: string) => (
        <th scope="col" className={cn(CELL, "py-3 text-right font-semibold", className)} aria-sort={sort === key ? "descending" : undefined}>
            <button
                type="button"
                onClick={() => setSort(key)}
                aria-label={t("offers.res.sortBy", { name: label })}
                className={cn("inline-flex items-center gap-1 whitespace-nowrap rounded-md hover:text-foreground", sort === key && "font-bold text-foreground")}
                data-testid={`offer-results-sort-${key}`}
            >
                {sort === key && <ArrowDown className="h-3 w-3" aria-hidden="true" />}
                {label}
            </button>
        </th>
    );

    return (
        <section className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-left text-xl font-black tracking-[-0.02em] text-foreground">{t("offers.res.table")}</h2>
                {tabs.length > 1 && (
                    <div className="flex flex-wrap gap-2" role="group" aria-label={t("offers.res.table")}>
                        {[null, ...tabs].map((x) => (
                            <button
                                key={x ?? "all"}
                                type="button"
                                aria-pressed={tab === x}
                                onClick={() => setPicked(x)}
                                className={cn(
                                    "inline-flex h-10 items-center gap-2 rounded-full border px-4 text-sm font-bold",
                                    tab === x ? "border-[var(--ink)] bg-[var(--ink)] text-white dark:border-primary dark:bg-primary dark:text-primary-foreground" : "border-[var(--card-border)] bg-[var(--card-bg)] text-foreground hover:border-[var(--ink)]/50",
                                )}
                                data-testid={`offer-results-tab-${x ?? "all"}`}
                            >
                                {t(`offers.res.tab.${x ?? "all"}`)}
                                <span className="text-xs tabular-nums opacity-60">{x ? rows.filter((r) => r.tab === x).length : rows.length}</span>
                            </button>
                        ))}
                    </div>
                )}
            </div>
            <div className={cn(CARD, "overflow-x-auto")}>
                <table className="w-full min-w-[640px] border-collapse text-sm" data-testid="offer-results-table">
                    <thead>
                        <tr className="border-b border-[var(--card-border)] text-xs text-muted">
                            <th scope="col" className={cn(CELL, "w-[36%] py-3 pl-4 text-left font-semibold lg:w-[32%] xl:pl-6")}>
                                {t("offers.res.h.offer")}
                            </th>
                            {head("orders", t("offers.res.h.orders"))}
                            <th scope="col" className={cn(CELL, "w-[27%] py-3 text-left font-semibold lg:w-[29%]")}>
                                {t("offers.res.h.ended")}
                            </th>
                            {anySaved && head("saved", t("offers.res.h.saved"), WIDE_ONLY)}
                            {seesCost && head("kept", t("offers.res.h.kept"))}
                            <th className="w-10" aria-hidden="true" />
                        </tr>
                    </thead>
                    <tbody>
                        {shown.map((row) => (
                            <Line key={row.key} row={row} face={faceOf(row)} best={row.key === bestKey} anySaved={anySaved} topKept={topKept} seesCost={seesCost} onOpen={() => onOpen(row)} />
                        ))}
                    </tbody>
                </table>
            </div>
        </section>
    );
}

interface LineProps {
    row: ResultRow;
    face: ResultFace;
    best: boolean;
    anySaved: boolean;
    /** The biggest kept figure of the table, for the bars under them. */
    topKept: number;
    seesCost: boolean;
    onOpen: () => void;
}

function Line({ row, face, best, anySaved, topKept, seesCost, onOpen }: LineProps) {
    const { t } = useLanguage();
    const dash: ReactNode = <span className="text-muted">—</span>;
    return (
        <tr onClick={onOpen} className="group cursor-pointer border-b border-[var(--card-border)] last:border-0 hover:bg-[var(--background-soft)]" data-testid={`offer-result-${row.kind}-${row.ids[0]}`}>
            <td className={cn(CELL, "pl-4 xl:pl-6")}>
                <div className="flex items-center gap-3 xl:gap-4">
                    {face.picture(64)}
                    <div className="flex min-w-0 flex-col gap-1">
                        <button
                            type="button"
                            onClick={(e) => {
                                e.stopPropagation();
                                onOpen();
                            }}
                            className="line-clamp-4 text-left text-[15px] font-bold leading-6 text-foreground xl:line-clamp-2"
                            dir="auto"
                        >
                            {face.title}
                        </button>
                        <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
                            {best && <Pill tone="ink">{t("offers.res.bestMark")}</Pill>}
                            {face.facts.map((fact) => (
                                <span key={fact} className="text-xs font-semibold text-muted" dir="auto">
                                    {fact}
                                </span>
                            ))}
                            <LiveMark row={row} />
                        </span>
                    </div>
                </div>
            </td>
            <td className={cn(CELL, "text-right")}>
                <div className="flex flex-col items-end gap-1.5">
                    <span className="text-[26px] font-black leading-none tabular-nums text-foreground">{row.orders.toLocaleString("en-US")}</span>
                    {row.shown !== null && row.shown > 0 && (
                        <span className="whitespace-nowrap text-xs font-semibold text-muted" dir="auto">
                            {t("offers.res.ofShown", { n: row.shown.toLocaleString("en-US") })}
                        </span>
                    )}
                </div>
            </td>
            <td className={CELL}>
                {row.orders === 0 ? (
                    <span className="text-xs font-semibold text-muted">{t("offers.res.none")}</span>
                ) : (
                    <div className="flex flex-col gap-2">
                        <OutcomeBar counts={row} className="h-3" />
                        <div className="flex flex-wrap gap-x-2 gap-y-1 lg:gap-x-3">
                            {OUTCOMES.filter((o) => row[o] > 0).map((o) => {
                                const Icon = OUTCOME_LOOK[o].icon;
                                return (
                                    <span key={o} title={t(`offers.res.o.${o}`)} className={cn("inline-flex items-center gap-1 text-xs font-semibold", OUTCOME_LOOK[o].ink)}>
                                        <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                                        {/* The words are in the card on top; a narrower screen keeps the icon. */}
                                        <span className="sr-only min-[1400px]:not-sr-only">{t(`offers.res.o.${o}`)}</span>
                                        <span className="font-black tabular-nums text-foreground">{row[o].toLocaleString("en-US")}</span>
                                    </span>
                                );
                            })}
                        </div>
                    </div>
                )}
            </td>
            {anySaved && <td className={cn(CELL, WIDE_ONLY, "text-right text-base font-bold text-foreground")}>{row.saved === null || row.orders === 0 ? dash : <MoneyFigure amount={row.saved} />}</td>}
            {seesCost && (
                <td className={cn(CELL, "text-right")}>
                    {row.kept === null || row.orders === 0 ? (
                        dash
                    ) : (
                        <div className="flex flex-col items-end gap-2">
                            <MoneyFigure amount={row.kept} className="text-[22px] font-black leading-none" />
                            <span className="flex h-1.5 w-28 justify-end overflow-hidden rounded-full bg-[var(--background-soft)]" aria-hidden="true">
                                <span
                                    className={cn("h-full rounded-full", row.kept < 0 ? "bg-[#E5243B]" : "bg-[var(--ink)] dark:bg-[#EFFF00]")}
                                    style={{ width: `${(Math.abs(row.kept) / topKept) * 100}%` }}
                                />
                            </span>
                            <span className="whitespace-nowrap text-xs font-semibold text-muted" dir="auto">
                                {row.costMissing > 0 ? t("offers.res.noCost", { count: row.costMissing }) : t(row.saved === null ? "offers.res.piece" : "offers.res.whole")}
                            </span>
                        </div>
                    )}
                </td>
            )}
            <td className="pr-4 text-muted">
                <ChevronRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
            </td>
        </tr>
    );
}
