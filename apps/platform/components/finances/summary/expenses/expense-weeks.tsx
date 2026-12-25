"use client";

import { useMemo, useState } from "react";
import { ChevronDown, Download, Pencil, Trash2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { useExpenseCategoryLabel } from "@/hooks/use-expense-category-label";
import { usePlanFeature } from "@/hooks/use-plan-feature";
import { useUpgradeStore } from "@/store/use-upgrade-store";
import { PlanTabLock } from "@/components/plans/plan-gate";
import { weekStartFor } from "@/lib/orders/date-presets";
import { expenseWeeks, type ExpenseWeek } from "@/lib/finance/expense-ledger";
import type { DayRange } from "@/lib/finance/summary-read";
import { autoExpenseTipKey, EXPENSE_CATEGORIES, isAutoExpense, type Expense, type ExpenseCategory } from "@/types/expense";
import { EXPENSE_COLORS } from "../colors";
import { Money, formatWhole } from "../money";
import { SummaryCard } from "../summary-card";
import { useLedgerDate } from "./use-ledger-date";

const WEEKS_SHOWN = 5;
const ICON_BUTTON = "flex size-9 items-center justify-center rounded-lg text-muted transition-colors hover:bg-black/5 hover:text-foreground dark:hover:bg-white/10";

interface ExpenseWeeksProps {
    expenses: readonly Expense[];
    /** The period's days: a week it cuts names only the days it counts. */
    days: DayRange;
    /** False hides edit and delete (the database refuses them without system.financials.edit). */
    canEdit: boolean;
    onEdit: (expense: Expense) => void;
    onDelete: (id: string) => void;
    onExport: () => void;
}

/**
 * The ledger by week, newest first, each week with its total. Meta ads, posted
 * day by day, are one line a week that opens, so the other costs are not lost
 * among them.
 */
export function ExpenseWeeks({ expenses, days, canEdit, onEdit, onDelete, onExport }: ExpenseWeeksProps) {
    const { t, language } = useLanguage();
    const dir = useTextDir();
    const categoryLabel = useExpenseCategoryLabel();
    const pro = usePlanFeature("expenses.pro");
    const showUpgrade = useUpgradeStore((s) => s.show);
    const [picked, setPicked] = useState<ExpenseCategory | null>(null);
    const [allWeeks, setAllWeeks] = useState(false);

    const present = EXPENSE_CATEGORIES.filter((c) => expenses.some((e) => e.category === c));
    // A kind whose last row was just deleted has no chip left to switch it off.
    const category = picked && present.includes(picked) ? picked : null;
    const weeks = useMemo(
        () => expenseWeeks(category ? expenses.filter((e) => e.category === category) : expenses, days, weekStartFor(language)),
        [expenses, days, category, language],
    );
    const shown = allWeeks ? weeks : weeks.slice(0, WEEKS_SHOWN);

    return (
        <SummaryCard
            title={t("finances.expense.allTitle")}
            textDir={dir}
            testId="expense-weeks"
            action={
                <button
                    type="button"
                    onClick={() => (pro.allowed ? onExport() : showUpgrade("expenses.pro"))}
                    className="flex items-center gap-2 rounded-xl border border-[var(--card-border)] px-3.5 py-2 text-[13px] font-medium text-foreground transition-colors hover:border-stone-400"
                >
                    <Download className="size-4" aria-hidden="true" />
                    {t("finances.expense.exportCsv")}
                    <PlanTabLock feature="expenses.pro" />
                </button>
            }
        >
            {present.length > 1 && (
                <div className="mb-4 flex flex-wrap gap-1.5">
                    <KindChip selected={category === null} onClick={() => setPicked(null)}>{t("finances.expense.list.all")}</KindChip>
                    {present.map((c) => (
                        <KindChip key={c} selected={category === c} onClick={() => setPicked(c)}>{categoryLabel(c)}</KindChip>
                    ))}
                </div>
            )}
            <div className="space-y-6">
                {shown.map((week) => (
                    <Week key={week.from} week={week} canEdit={canEdit} onEdit={onEdit} onDelete={onDelete} />
                ))}
            </div>
            {weeks.length > WEEKS_SHOWN && (
                <button
                    type="button"
                    onClick={() => setAllWeeks((v) => !v)}
                    className="mx-auto mt-5 rounded-lg px-4 py-2 text-[13px] font-medium text-muted transition-colors hover:bg-black/5 hover:text-foreground dark:hover:bg-white/10"
                >
                    <bdi>{allWeeks ? t("fin.exp.lessWeeks") : t("fin.exp.allWeeks", { n: formatWhole(weeks.length), count: weeks.length })}</bdi>
                </button>
            )}
        </SummaryCard>
    );
}

function KindChip({ selected, onClick, children }: { selected: boolean; onClick: () => void; children: string }) {
    return (
        <button
            type="button"
            aria-pressed={selected}
            onClick={onClick}
            className={cn(
                "whitespace-nowrap rounded-full border px-3 py-1.5 text-[12.5px] font-medium transition-colors",
                selected
                    ? "border-transparent bg-stone-900 text-stone-50 dark:bg-stone-100 dark:text-stone-900"
                    : "border-[var(--card-border)] text-muted hover:border-stone-400 hover:text-foreground",
            )}
        >
            {children}
        </button>
    );
}

function Week({ week, canEdit, onEdit, onDelete }: { week: ExpenseWeek } & Pick<ExpenseWeeksProps, "canEdit" | "onEdit" | "onDelete">) {
    const { t } = useLanguage();
    const day = useLedgerDate();
    const days = week.from === week.to ? day(week.from) : t("fin.exp.days", { from: day(week.from), to: day(week.to) });
    return (
        <section data-week={week.from}>
            <header className="flex items-baseline justify-between gap-4 border-b border-[var(--card-border)] pb-2">
                <h3 className="flex min-w-0 items-baseline gap-2 text-[14px] font-semibold text-foreground">
                    {week.name && <bdi>{t(week.name === "this" ? "orders.dateLabel.thisWeek" : "orders.dateLabel.lastWeek")}</bdi>}
                    <bdi className={cn(week.name && "text-[12.5px] font-normal text-muted")}>{days}</bdi>
                </h3>
                <Money value={week.total} className="text-[14px] font-semibold text-foreground" />
            </header>
            <ul className="divide-y divide-[var(--card-border)]/60">
                {week.rows.map((expense) => (
                    <ExpenseRow key={expense.id} expense={expense} canEdit={canEdit} onEdit={onEdit} onDelete={onDelete} />
                ))}
                {week.ads.length > 0 && <AdsRow rows={week.ads} />}
            </ul>
        </section>
    );
}

function ExpenseRow({ expense, canEdit, onEdit, onDelete }: { expense: Expense } & Pick<ExpenseWeeksProps, "canEdit" | "onEdit" | "onDelete">) {
    const { t } = useLanguage();
    const categoryLabel = useExpenseCategoryLabel();
    const day = useLedgerDate();
    const kind = categoryLabel(expense.category);
    // Written for the merchant (a till payout, a partner's payment): the database refuses a change to it.
    const auto = isAutoExpense(expense);
    return (
        <li className="flex items-center gap-3 py-2.5">
            <Dot category={expense.category} />
            <div className="min-w-0 flex-1 text-left">
                <div className="flex min-w-0 items-center gap-2 text-[14px] font-medium text-foreground">
                    <bdi className="truncate">{expense.description || kind}</bdi>
                    {auto && <AutoBadge expense={expense} />}
                </div>
                <div className="text-[12px] text-muted">
                    {/* The kind is the title when nothing was written; it is not said twice. */}
                    <bdi>
                        {[expense.description ? kind : null, day(expense.expense_date), expense.is_recurring ? t("finances.expense.list.recurring") : null]
                            .filter(Boolean)
                            .join(" · ")}
                    </bdi>
                </div>
            </div>
            <Money value={expense.amount} className="text-[14px] font-semibold text-foreground" />
            {canEdit && !auto && (
                <div className="flex shrink-0">
                    <button type="button" className={ICON_BUTTON} onClick={() => onEdit(expense)} aria-label={t("finances.expense.list.edit")} title={t("finances.expense.list.edit")}>
                        <Pencil className="size-4" aria-hidden="true" />
                    </button>
                    <button type="button" className={cn(ICON_BUTTON, "hover:text-rose-600 dark:hover:text-rose-400")} onClick={() => onDelete(expense.id)} aria-label={t("finances.expense.list.delete")} title={t("finances.expense.list.delete")}>
                        <Trash2 className="size-4" aria-hidden="true" />
                    </button>
                </div>
            )}
        </li>
    );
}

/** A week of Meta ads: one line, its days inside. They are read-only: the sync keeps them in step. */
function AdsRow({ rows }: { rows: readonly Expense[] }) {
    const { t } = useLanguage();
    const day = useLedgerDate();
    const [open, setOpen] = useState(false);
    return (
        <li>
            <button
                type="button"
                aria-expanded={open}
                onClick={() => setOpen((v) => !v)}
                className="-mx-2 flex w-[calc(100%+1rem)] items-center gap-3 rounded-lg px-2 py-2.5 text-left transition-colors hover:bg-black/[0.03] dark:hover:bg-white/5"
            >
                <Dot category={rows[0].category} />
                <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1">
                    <bdi className="text-[14px] font-medium text-foreground">{t("fin.exp.metaAds")}</bdi>
                    <AutoBadge expense={rows[0]} />
                    <bdi className="text-[12px] text-muted">{t("fin.exp.autoDays", { n: formatWhole(rows.length), count: rows.length })}</bdi>
                </span>
                <Money value={rows.reduce((sum, row) => sum + row.amount, 0)} className="text-[14px] font-semibold text-foreground" />
                <ChevronDown className={cn("size-4 shrink-0 text-muted transition-transform", open && "rotate-180")} aria-hidden="true" />
            </button>
            {open && (
                <ul className="mb-2 ms-[22px] space-y-1.5 border-s border-[var(--card-border)] ps-4">
                    {rows.map((row) => (
                        <li key={row.id} className="flex items-baseline justify-between gap-4 pe-7 text-[13px] text-muted">
                            <bdi>{day(row.expense_date)}</bdi>
                            <Money value={row.amount} />
                        </li>
                    ))}
                </ul>
            )}
        </li>
    );
}

function AutoBadge({ expense }: { expense: Expense }) {
    const { t } = useLanguage();
    return (
        <span
            className="shrink-0 rounded-md bg-black/5 px-1.5 py-0.5 text-[11px] font-medium text-muted dark:bg-white/10"
            title={t(autoExpenseTipKey(expense))}
        >
            {t("finances.expense.list.auto")}
        </span>
    );
}

function Dot({ category }: { category: ExpenseCategory }) {
    return <span className="size-2.5 shrink-0 rounded-[3px]" style={{ background: EXPENSE_COLORS[category] }} aria-hidden="true" />;
}
