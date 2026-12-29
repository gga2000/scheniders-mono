"use client";

import { AlertCircle, Plus, Receipt } from "lucide-react";
import { cn } from "@/lib/utils";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { useExpensesLedger } from "@/hooks/use-expenses-ledger";
import { useExpenseCategoryLabel } from "@/hooks/use-expense-category-label";
import { usePlanFeature } from "@/hooks/use-plan-feature";
import { PlanLockedTile } from "@/components/plans/plan-gate";
import { ExpenseFormModal } from "@/components/finances/expense-form-modal";
import { isAutoExpense } from "@/types/expense";
import { changePct } from "@/lib/finance/summary";
import { recurringExpenses } from "@/lib/finance/expense-ledger";
import { ChangeChip, isShownChange } from "../change-chip";
import { formatWhole } from "../money";
import { StripCell } from "../strip-cell";
import { StripMoney, TabStrip } from "../tab-strip";
import { SummaryCard } from "../summary-card";
import { ExpenseKinds } from "./expense-kinds";
import { ExpenseWeeks } from "./expense-weeks";
import { RepeatingExpenses } from "./repeating-expenses";

interface ExpensesViewProps {
    period: { start: Date; end: Date };
    comparePeriod: { start: Date; end: Date } | null;
    dateRangeStrings: { startDate: string; endDate: string };
}

/** Past this share one kind of cost is worth a warning. */
const CONCENTRATED_PCT = 50;

/**
 * The Expenses tab of the Finances page, in the Summary's look: the total on
 * the dark strip, one bar per kind of cost, then the ledger by week. The
 * Advanced page draws the same ledger its own way (hub/expenses).
 */
export function ExpensesView(range: ExpensesViewProps) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const categoryLabel = useExpenseCategoryLabel();
    // Start keeps the ledger; the breakdown, the repeating costs and the export are Team's (expenses.pro).
    const pro = usePlanFeature("expenses.pro");
    const { expenses, loading, totals, canEdit, form, openAdd, openEdit, remove, exportCsv } = useExpensesLedger(range);

    // Nothing read yet: the strip stands at its own height with a dash for each figure, so it does not jump.
    const reading = loading && expenses.length === 0;
    const money = (amount: number) => (reading ? "—" : <StripMoney value={amount} />);

    // What an integration posts every day repeats by nature: only the merchant's own costs are listed.
    const repeating = recurringExpenses(expenses.filter((e) => !isAutoExpense(e)), categoryLabel);
    const kinds = totals.sortedCategories.filter((c) => c.amount > 0);
    const top = totals.topCategory;
    const change = totals.prev > 0 ? changePct(totals.current, totals.prev) : null;

    return (
        <div className={cn("space-y-5 transition-opacity", loading && !reading && "opacity-60")} aria-busy={loading} data-testid="expenses-view">
            <TabStrip
                name={t("finances.expense.ledger")}
                testId="expenses-strip"
                cells={4}
                label={t("fin.exp.total")}
                hint={t("fin.exp.total.hint")}
                figure={money(totals.current)}
                note={
                    reading ? null : isShownChange(change)
                        ? <><ChangeChip value={change} lowerIsBetter /><span>{t("fin.strip.vsBefore")}</span></>
                        : <bdi>{t("fin.exp.entries", { n: formatWhole(totals.count), count: totals.count })}</bdi>
                }
                action={canEdit && (
                    <button
                        type="button"
                        data-guide="add-expense"
                        onClick={openAdd}
                        className="flex items-center gap-2 whitespace-nowrap rounded-xl bg-stone-50 px-4 py-2.5 text-[13.5px] font-semibold text-stone-900 transition-colors hover:bg-white"
                    >
                        <Plus className="size-4" aria-hidden="true" />
                        {t("finances.expense.add")}
                    </button>
                )}
            >
                <StripCell order={1} testId="per_day" label={t("fin.exp.perDay")} hint={t("fin.exp.perDay.hint")} value={money(totals.dailyAvg)} />
                <StripCell
                    order={2}
                    testId="before"
                    label={t("fin.exp.before")}
                    hint={t("fin.exp.before.hint")}
                    value={totals.prev > 0 ? money(totals.prev) : "—"}
                    note={reading || totals.prev > 0 ? null : t("finances.expense.kpi.noPrior")}
                />
                <StripCell
                    order={3}
                    testId="biggest"
                    label={t("fin.exp.biggest")}
                    hint={t("fin.exp.biggest.hint")}
                    value={top ? <bdi className="block truncate" title={categoryLabel(top.category)}>{categoryLabel(top.category)}</bdi> : "—"}
                    note={top && <bdi>{t("fin.exp.ofSpend", { pct: Math.round(totals.topShare) })}</bdi>}
                />
                <StripCell
                    order={4}
                    testId="repeating"
                    label={t("fin.exp.repeating")}
                    hint={t("fin.exp.repeating.hint")}
                    value={reading ? "—" : formatWhole(repeating.length)}
                    note={!reading && repeating.length === 0 ? t("finances.expense.kpi.none") : null}
                />
            </TabStrip>

            {reading ? (
                <div className="h-[220px] animate-pulse rounded-2xl bg-[var(--card-bg)]" />
            ) : expenses.length === 0 ? (
                <SummaryCard title={t("finances.expense.emptyTitle")} textDir={dir} testId="expenses-empty">
                    <div className="flex flex-col items-center gap-4 py-6 text-center">
                        <Receipt className="size-9 text-muted" aria-hidden="true" />
                        <p className="max-w-md text-[14px] leading-relaxed text-muted" dir={dir}>{t("finances.expense.emptyBody")}</p>
                        {canEdit && (
                            <button
                                type="button"
                                onClick={openAdd}
                                className="inline-flex items-center gap-2 rounded-xl bg-[var(--ink)] px-5 py-2.5 text-[13.5px] font-semibold text-white hover:opacity-90"
                            >
                                <Plus className="size-4" aria-hidden="true" />
                                {t("finances.expense.logFirst")}
                            </button>
                        )}
                    </div>
                </SummaryCard>
            ) : (
                <>
                    {pro.allowed ? (
                        <div className={repeating.length > 0 ? "grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]" : undefined}>
                            <SummaryCard title={t("finances.expense.whereTitle")} textDir={dir} testId="expense-kinds" className="h-full">
                                <ExpenseKinds kinds={kinds} total={totals.current} />
                                {/* One kind is always 100% of the spend: the warning needs a mix to compare. */}
                                {top && kinds.length > 1 && totals.topShare > CONCENTRATED_PCT && (
                                    <p className="mt-5 flex items-start gap-2 text-left text-[13px] leading-relaxed text-muted">
                                        <AlertCircle className="mt-0.5 size-4 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden="true" />
                                        <bdi>
                                            {t("finances.expense.concentration", { category: categoryLabel(top.category), pct: totals.topShare.toFixed(0) })}{" "}
                                            {t("finances.expense.concentrationHint")}
                                        </bdi>
                                    </p>
                                )}
                            </SummaryCard>
                            {repeating.length > 0 && <RepeatingExpenses rows={repeating} />}
                        </div>
                    ) : (
                        <PlanLockedTile feature="expenses.pro" sample="spending" title={t("finances.expense.whereTitle")} className="min-h-[180px]" />
                    )}
                    <ExpenseWeeks expenses={expenses} days={range.dateRangeStrings} canEdit={canEdit} onEdit={openEdit} onDelete={(id) => void remove(id)} onExport={exportCsv} />
                </>
            )}

            <ExpenseFormModal {...form} mode={form.expense ? "edit" : "add"} />
        </div>
    );
}
