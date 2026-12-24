"use client";

import { useMemo, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ArrowUpRight, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import {
    isComparablePeriod,
    lensChange,
    throughLens,
    waterfall,
    wholePercents,
    type CostLineId,
    type FinanceSummary,
    type Lens,
    type ProfitStatement as Statement,
} from "@/lib/finance/summary";
import { ChangeChip, isShownChange } from "./change-chip";
import { COST_COLORS, PROFIT_COLOR } from "./colors";
import type { FinanceTab } from "./finance-tabs";
import { LensSwitch } from "./lens-switch";
import { COURIER_PAYMENTS_ID } from "./courier-payments";
import { UNPAID_ORDERS_ID } from "./unpaid-orders";
import { Money, formatWhole, useMoneyText } from "./money";
import { StatementDetail } from "./statement-detail";
import { SummaryCard } from "./summary-card";

interface ProfitStatementProps {
    summary: FinanceSummary;
    statement: Statement;
    /** The statement of the period before; null when no comparison is on (or it has not loaded). */
    previous: Statement | null;
    onOpenTab: (tab: FinanceTab) => void;
}

/** 12 / 3.4 / 0.2: one decimal only under ten, so the column stays short. */
function pct(share: number): string {
    const value = Math.abs(share) * 100;
    // Whole percents, as the shares sit in one column; a decimal only for a share under 1%.
    return value >= 1 ? String(Math.round(value)) : value.toFixed(1).replace(/\.0$/, "");
}

/**
 * Fixed side columns: every row is its own grid, so an `auto` column sized by one row's text (a long
 * change label) shrank only that row's bar track and broke the staircase. Fixed widths keep every
 * track the same length, so the bars line up to the pixel.
 */
const ROW = "grid w-full grid-cols-[190px_minmax(0,1fr)_112px_200px] items-center gap-x-[18px] "
    // On a phone: name and amount side by side, the share under the name, the bar thin across the bottom.
    + "max-md:grid-cols-[minmax(0,1fr)_auto] max-md:gap-x-3 max-md:gap-y-1 "
    + "max-md:[&>*:nth-child(2)]:col-span-2 max-md:[&>*:nth-child(2)]:row-start-3 max-md:[&>*:nth-child(2)]:h-2 "
    + "max-md:[&>*:nth-child(3)]:col-start-1 max-md:[&>*:nth-child(3)]:row-start-2 max-md:[&>*:nth-child(3)]:justify-self-start "
    + "max-md:[&>*:nth-child(4)]:col-start-2 max-md:[&>*:nth-child(4)]:row-start-1 max-md:[&>*:nth-child(4)]:row-span-2";
const EASE_OUT = [0.16, 1, 0.3, 1] as const;

/**
 * The profit statement as a staircase: sales as one full bar, then each cost
 * biting its share off what the lines above left, down to the net profit as a
 * ruled total, the way a receipt ends (the dark strip above is the page's one
 * dark block). The switch re-reads every figure per order. A cost line opens
 * to show what is inside it; lines with nothing in them fold into one quiet
 * sentence. With a period to compare against, each
 * line carries an arrow beside its amount: the figure on screen against the
 * same figure before.
 */
export function ProfitStatement({ summary, statement, previous, onOpenTab }: ProfitStatementProps) {
    const { t, language } = useLanguage();
    const dir = useTextDir();
    const reduceMotion = useReducedMotion();
    const money = useMoneyText();
    // Refunds the courier paid that the shop has not marked yet: until it does, the net profit below is too high.
    const refundsOpen = summary.cash.statement.returns_open_orders;
    // Delivered orders the ordinary delivery company has not put on a statement yet: its fee on them is
    // only known from that statement, so the net profit below does not take it off yet.
    const feePending = Math.max(summary.cash.split.unpaid_orders - summary.cash.split.unpaid_prime, 0);
    // The unpaid list names only orders that still owe money: link to it only when it holds one of
    // these orders, since a free one is counted there but never shown.
    const feePendingListed = summary.cash.unpaid_list.some((order) => !order.prime);
    const [open, setOpen] = useState<CostLineId | null>(null);
    const [lens, setLens] = useState<Lens>("total");
    const steps = useMemo(() => new Map(waterfall(statement).map((step) => [step.id, step])), [statement]);

    const loss = statement.netProfit < 0;
    /** What the cost bars leave of the track: the profit, drawn on its own row so the staircase ends in it. */
    const leftShare = Math.max(1 - [...steps.values()].reduce((sum, step) => sum + step.width, 0), 0);
    /** The green row that ends the staircase: what stays of the sales, with its share. */
    const showLeft = !loss && statement.sales > 0 && leftShare > 0;
    const perThousand = statement.margin === null ? null : Math.round(Math.abs(statement.margin) * 1000);
    const shown = statement.lines.filter((line) => line.amount !== 0);
    // With no sale and no cost at all the net profit is a plain zero, so naming every empty line as a
    // reason it may be too high says nothing; the empty card above the statement already explains it.
    const empty = statement.sales === 0 && shown.length === 0 ? [] : statement.lines.filter((line) => line.amount === 0);
    // The share column, costs then what is left: whole percents that add up to 100 (as in the products
    // table) when every part is a whole point or more; otherwise each one on its own, a small one with a decimal.
    const shareParts = [...shown.map((line) => line.share), statement.margin ?? 0];
    const wholeShares = !loss && statement.sales > 0 && shareParts.every((share) => share * 100 >= 1);
    const sharePercents = wholeShares ? wholePercents(shareParts).map(String) : shareParts.map((share) => pct(share));
    const sharesOfSales = { lines: new Map(shown.map((line, i) => [line.id, sharePercents[i]])), left: sharePercents[shareParts.length - 1] };
    /** The change of a figure against the period before, through the chosen lens; null when it is not worth showing. */
    const change = (value: number, before: number | undefined) => {
        if (!previous || before === undefined || !isComparablePeriod(statement, previous)) return null;
        const pctChange = lensChange(value, statement, before, previous, lens);
        return isShownChange(pctChange) ? pctChange : null;
    };
    const salesChange = change(statement.sales, previous?.sales);
    const netChange = change(statement.netProfit, previous?.netProfit);
    const lineChanges = new Map(shown.map((line) => [line.id, change(line.amount, previous?.lines.find((l) => l.id === line.id)?.amount)]));
    /**
     * A cost that was close to nothing in the period before (ten times smaller or less): its change is too
     * big for an arrow, so the row says so in words, and when it explains most of a fall in profit, the
     * net line names it, so a red arrow on net profit never stands without its cause.
     */
    const comparable = previous !== null && isComparablePeriod(statement, previous);
    const beforeOf = (id: CostLineId) => previous?.lines.find((l) => l.id === id)?.amount ?? 0;
    const newCosts = comparable ? shown.filter((line) => line.amount > 0 && beforeOf(line.id) * 10 <= line.amount) : [];
    const profitFall = previous ? previous.netProfit - statement.netProfit : 0;
    const fallCause =
        netChange !== null && netChange < 0 && profitFall > 0
            ? newCosts
                  .map((line) => ({ line, rise: line.amount - beforeOf(line.id) }))
                  .sort((x, y) => y.rise - x.rise)
                  .find(({ rise }) => rise * 2 >= profitFall)?.line ?? null
            : null;
    const compared = salesChange !== null || netChange !== null || [...lineChanges.values()].some((value) => value !== null);
    /** A comparison is on, but the period before sold too little to be a fair base: say why no arrow shows. */
    const tooThinBefore = previous !== null && !isComparablePeriod(statement, previous);
    const compareNote = compared ? t("fin.statement.compare") : tooThinBefore ? t("fin.statement.noCompare") : null;
    /** A figure through the chosen lens; a dash when the lens has no base (no order delivered). */
    const amount = (value: number, className: string, options: { minus?: boolean; unitClassName?: string } = {}) => {
        const read = throughLens(value, statement, lens);
        if (read === null) return <span className={cn("text-right text-muted", className)}>—</span>;
        return <Money value={read} minus={options.minus} className={cn("text-right", className)} unitClassName={options.unitClassName} />;
    };

    return (
        <SummaryCard
            title={t("fin.statement.title")}
            sub={compareNote ? `${t("fin.statement.sub")} ${compareNote}` : t("fin.statement.sub")}
            textDir={dir}
            testId="profit-statement"
            action={<LensSwitch value={lens} onChange={setLens} />}
        >
            <div className={cn(ROW, "py-[11px]")} data-line="sales">
                <span className="text-left text-[15px] font-bold text-foreground" dir={dir}>{t("fin.line.sales")}</span>
                {/* With nothing sold the bar is the bare track the cost rows draw on, not a full dark bar for zero. */}
                <span className={cn("h-[30px] rounded-[9px]", statement.sales > 0 ? "bg-stone-900 dark:bg-stone-100" : "bg-stone-500/10")} />
                <span className="whitespace-nowrap text-right text-[13px] tabular-nums text-muted" dir={dir}>
                    <bdi>{t("fin.strip.sales.note", { n: formatWhole(statement.orders), count: statement.orders })}</bdi>
                </span>
                <span className="flex items-baseline justify-end gap-3 max-md:flex-col-reverse max-md:items-end max-md:gap-0.5">
                    {salesChange !== null && (
                        <span data-change="sales">
                            <ChangeChip value={salesChange} surface="card" />
                        </span>
                    )}
                    {amount(statement.sales, "text-[20px] font-bold text-foreground")}
                </span>
            </div>

            {shown.map((line) => {
                const expanded = open === line.id;
                const step = steps.get(line.id);
                const lineChange = lineChanges.get(line.id) ?? null;
                return (
                    <div key={line.id} className="border-t border-[var(--card-border)]" data-line={line.id}>
                        <button
                            type="button"
                            onClick={() => setOpen(expanded ? null : line.id)}
                            aria-expanded={expanded}
                            className={cn(ROW, "-mx-2 w-[calc(100%+16px)] rounded-xl px-2 py-[11px] text-left transition-colors hover:bg-[var(--background-soft)]")}
                        >
                            <span className="flex min-w-0 items-center gap-2.5">
                                <span className="size-2.5 shrink-0 rounded-[3px]" style={{ background: COST_COLORS[line.id] }} aria-hidden="true" />
                                <span className="truncate text-[15px] font-medium text-foreground" dir={dir}>{t(`fin.line.${line.id}`)}</span>
                                <ChevronRight
                                    className={cn("size-3.5 shrink-0 text-muted transition-transform", expanded && "rotate-90")}
                                    aria-hidden="true"
                                />
                            </span>
                            <span className="relative h-[30px]" aria-hidden="true">
                                {step && (
                                    <>
                                        <span
                                            className="absolute inset-y-0 left-0 rounded-[9px] bg-stone-500/10"
                                            style={{ width: `${(step.start + step.width) * 100}%` }}
                                        />
                                        <motion.span
                                            className="absolute inset-y-0 min-w-[6px] rounded-[9px]"
                                            style={{ background: COST_COLORS[line.id] }}
                                            initial={reduceMotion ? false : { left: `${(step.start + step.width) * 100}%`, width: "0%" }}
                                            animate={{ left: `${step.start * 100}%`, width: `${step.width * 100}%` }}
                                            transition={{ duration: 0.7, ease: EASE_OUT }}
                                        />
                                    </>
                                )}
                            </span>
                            <span className="whitespace-nowrap text-right text-[13px] tabular-nums text-muted" dir={dir}>
                                {statement.sales > 0 ? t("fin.line.ofSales", { pct: sharesOfSales.lines.get(line.id) ?? pct(line.share) }) : ""}
                            </span>
                            <span className="flex flex-col items-end">
                                <span className="flex items-baseline justify-end gap-3 max-md:flex-col-reverse max-md:items-end max-md:gap-0.5">
                                    {lineChange !== null && (
                                        <span data-change={line.id}>
                                            <ChangeChip value={lineChange} lowerIsBetter surface="card" />
                                        </span>
                                    )}
                                    {amount(line.amount, "text-[18px] font-semibold text-foreground", { minus: true })}
                                </span>
                                {/* Under the amount, not beside it: beside it the label would need a wider column. */}
                                {lineChange === null && newCosts.includes(line) && (
                                    <span className="whitespace-nowrap text-right text-[12px] font-medium text-muted" dir={dir} data-change={line.id} data-new-cost>
                                        {t("fin.line.newCost")}
                                    </span>
                                )}
                            </span>
                        </button>
                        <AnimatePresence initial={false}>
                            {expanded && (
                                <motion.div
                                    initial={{ height: 0, opacity: 0 }}
                                    animate={{ height: "auto", opacity: 1 }}
                                    exit={{ height: 0, opacity: 0 }}
                                    transition={{ duration: 0.2 }}
                                    className="overflow-hidden"
                                >
                                    <StatementDetail line={line} summary={summary} onOpenTab={onOpenTab} averaged={lens !== "total"} />
                                </motion.div>
                            )}
                        </AnimatePresence>
                    </div>
                );
            })}

            {showLeft && (
                <div className={cn(ROW, "border-t border-[var(--card-border)] py-[11px]")} data-testid="statement-left">
                    <span className="flex min-w-0 items-center gap-2.5">
                        <span className="size-2.5 shrink-0 rounded-[3px]" style={{ background: PROFIT_COLOR }} aria-hidden="true" />
                        <span className="truncate text-[15px] font-medium text-foreground" dir={dir}>{t("fin.line.left")}</span>
                    </span>
                    <span className="relative h-[30px]" aria-hidden="true">
                        <motion.span
                            className="absolute inset-y-0 left-0 min-w-[6px] rounded-[9px]"
                            style={{ background: PROFIT_COLOR }}
                            initial={reduceMotion ? false : { width: "0%" }}
                            animate={{ width: `${leftShare * 100}%` }}
                            transition={{ duration: 0.7, ease: EASE_OUT }}
                        />
                    </span>
                    <span className="whitespace-nowrap text-right text-[13px] tabular-nums text-muted" dir={dir}>
                        {statement.margin !== null && t("fin.line.ofSales", { pct: sharesOfSales.left })}
                    </span>
                    <span className="flex justify-end">
                        {amount(statement.netProfit, "text-[18px] font-semibold text-emerald-600 dark:text-emerald-400")}
                    </span>
                </div>
            )}

            <div className="mt-3 flex items-end justify-between gap-6 max-md:flex-col max-md:items-start max-md:gap-2 border-t-2 border-foreground pt-4" data-line="net">
                <div className="min-w-0">
                    <div className="text-left text-[17px] font-bold text-foreground" dir={dir}>{t("fin.line.net")}</div>
                    {/* What stays of each 1,000, only when the green row above does not already show it as a share of sales. */}
                    {perThousand !== null && !showLeft && (
                        <p className="mt-1 text-left text-[13.5px] leading-relaxed text-muted" dir={dir} data-testid="statement-plain">
                            {t(loss ? "fin.statement.lose" : "fin.statement.keep", { n: formatWhole(perThousand) })}
                        </p>
                    )}
                    {fallCause && (
                        <p className="mt-1 text-left text-[13.5px] leading-relaxed text-muted" dir={dir} data-testid="statement-fall-cause">
                            {t("fin.statement.fallCause", { line: t(`fin.line.${fallCause.id}`), amount: money(fallCause.amount) })}
                        </p>
                    )}
                </div>
                <span className="flex shrink-0 items-baseline gap-3">
                    {netChange !== null && (
                        <span data-change="net">
                            <ChangeChip value={netChange} surface="card" />
                        </span>
                    )}
                    {amount(
                        statement.netProfit,
                        cn(
                            "text-[30px] font-bold leading-none tracking-[-0.02em]",
                            loss ? "text-rose-600 dark:text-rose-400" : "text-emerald-600 dark:text-emerald-400",
                        ),
                    )}
                </span>
            </div>
            {/* Under the net profit: why the figure above may be too high, under one heading, one cause a line,
                each with what to do right after its own sentence, rather than break the subtraction above. */}
            {(empty.length > 0 || refundsOpen > 0 || feePending > 0) && (
                <div className="mt-3 border-t border-[var(--card-border)] pb-1 pt-3 text-[13.5px]" data-testid="statement-too-high">
                    <p className="text-left font-medium text-foreground" dir={dir}>
                        {t("fin.statement.tooHigh")}
                    </p>
                    <ul className="mt-1.5 space-y-1.5 text-muted">
                        {empty.length > 0 && (
                            <li className="text-left" dir={dir} data-testid="statement-quiet">
                                <span>
                                    {t("fin.statement.none", {
                                        // As a sentence ("in «Salaries» or in «Other costs»"), each line by its name on the card.
                                        lines: empty
                                            .map((line) => (language === "ar" ? `«${t(`fin.line.${line.id}`)}»` : `“${t(`fin.line.${line.id}`)}”`))
                                            .join(t("fin.statement.none.or")),
                                    })}
                                </span>
                                <button
                                    type="button"
                                    onClick={() => onOpenTab("expenses")}
                                    className="ms-2 inline-flex items-center gap-1 whitespace-nowrap align-baseline font-semibold text-foreground underline decoration-foreground/30 underline-offset-4 hover:decoration-current"
                                >
                                    {t("fin.statement.addExpense")}
                                    <ArrowUpRight className="size-3.5" aria-hidden="true" />
                                </button>
                            </li>
                        )}
                        {refundsOpen > 0 && (
                            <li className="text-left" dir={dir} data-testid="statement-refunds-open">
                                <span>
                                    <bdi>{t("fin.statement.refundsOpen", { amount: money(-summary.cash.statement.returns_open) })}</bdi>
                                </span>
                                <a
                                    href={`#${COURIER_PAYMENTS_ID}`}
                                    className="ms-2 inline-flex items-center gap-1 whitespace-nowrap align-baseline font-semibold text-foreground underline decoration-foreground/30 underline-offset-4 hover:decoration-current"
                                >
                                    {t("fin.alert.refundsOpen.open")}
                                    <ArrowUpRight className="size-3.5" aria-hidden="true" />
                                </a>
                            </li>
                        )}
                        {feePending > 0 && (
                            <li className="text-left" dir={dir} data-testid="statement-fee-pending">
                                <span>
                                    <bdi>{t("fin.statement.feePending", { n: formatWhole(feePending), count: feePending })}</bdi>
                                </span>
                                {feePendingListed && (
                                    <a
                                        href={`#${UNPAID_ORDERS_ID}`}
                                        className="ms-2 inline-flex items-center gap-1 whitespace-nowrap align-baseline font-semibold text-foreground underline decoration-foreground/30 underline-offset-4 hover:decoration-current"
                                        data-testid="statement-fee-pending-link"
                                    >
                                        {t("fin.alert.refundsOpen.open")}
                                        <ArrowUpRight className="size-3.5" aria-hidden="true" />
                                    </a>
                                )}
                            </li>
                        )}
                    </ul>
                </div>
            )}
        </SummaryCard>
    );
}
