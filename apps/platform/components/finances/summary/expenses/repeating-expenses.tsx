"use client";

import { useLanguage, useTextDir } from "@/hooks/use-language";
import { useExpenseCategoryLabel } from "@/hooks/use-expense-category-label";
import type { RecurringExpense } from "@/lib/finance/expense-ledger";
import { EXPENSE_COLORS } from "../colors";
import { Money, formatWhole } from "../money";
import { SummaryCard } from "../summary-card";
import { useLedgerDate } from "./use-ledger-date";

const SHOWN = 5;

/** The merchant's own costs that come back: marked as repeating, or written twice or more. */
export function RepeatingExpenses({ rows }: { rows: readonly RecurringExpense[] }) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const categoryLabel = useExpenseCategoryLabel();
    const day = useLedgerDate();
    return (
        <SummaryCard title={t("fin.exp.repeating.title")} sub={t("fin.exp.repeating.hint")} textDir={dir} testId="repeating-expenses" className="h-full">
            <ul className="space-y-3">
                {rows.slice(0, SHOWN).map((row) => (
                    <li key={row.key} className="flex items-baseline justify-between gap-4">
                        <div className="min-w-0">
                            <div className="flex items-center gap-2 text-[13.5px] font-medium text-foreground">
                                <span className="size-2.5 shrink-0 rounded-[3px]" style={{ background: EXPENSE_COLORS[row.category] }} aria-hidden="true" />
                                <bdi className="truncate">{row.description}</bdi>
                            </div>
                            <div className="mt-0.5 ps-[18px] text-[12px] text-muted">
                                <bdi>
                                    {row.description === categoryLabel(row.category) ? "" : `${categoryLabel(row.category)} · `}
                                    {t("fin.exp.repeating.row", { n: formatWhole(row.occurrences), count: row.occurrences, date: day(row.lastDate) })}
                                </bdi>
                            </div>
                        </div>
                        <Money value={row.totalSpent} className="text-[14px] font-semibold text-foreground" />
                    </li>
                ))}
            </ul>
            {rows.length > SHOWN && (
                <p className="mt-3 text-left text-[12.5px] text-muted" dir={dir}>
                    {t(rows.length - SHOWN === 1 ? "finances.expense.radar.moreOne" : "finances.expense.radar.more", { count: rows.length - SHOWN })}
                </p>
            )}
        </SummaryCard>
    );
}
