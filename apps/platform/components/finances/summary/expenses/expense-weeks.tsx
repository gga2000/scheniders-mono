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
import { expenseWeeks, type AutoExpenseGroup, type ExpenseWeek } from "@/lib/finance/expense-ledger";
import { EXPENSE_CATEGORIES, type Expense, type ExpenseCategory } from "@/types/expense";
import { EXPENSE_COLORS } from "../colors";
import { Money, formatWhole } from "../money";
import { SummaryCard } from "../summary-card";
import { useLedgerDate } from "./use-ledger-date";

const WEEKS_SHOWN = 5;
const META_ADS = "meta_ads";
const ICON_BUTTON = "flex size-9 items-center justify-center rounded-lg text-muted transition-colors hover:bg-black/5 hover:text-foreground dark:hover:bg-white/10";

interface ExpenseWeeksProps {
    expenses: readonly Expense[];
    /** False hides edit and delete (the database refuses them without system.financials.edit). */
    canEdit: boolean;
    onEdit: (expense: Expense) => void;
    onDelete: (id: string) => void;
    onExport: () => void;
}

/**
 * The ledger by week, newest first, each week with its total. What an
 * integration posts day by day (Meta ads) is one line a week that opens, so
 * the costs written by hand are not lost among it.
 */
export function ExpenseWeeks({ expenses, canEdit, onEdit, onDelete, onExport }: ExpenseWeeksProps) {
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
        () => expenseWeeks(category ? expenses.filter((e) => e.category === category) : expenses, weekStartFor(language)),
        [expenses, category, language],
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
    const days = t("fin.exp.days", { from: day(week.from), to: day(week.to) });
    return (
        <section data-week={week.from}>
            <header className="flex items-baseline justify-between gap-4 border-b border-[var(--card-border)] pb-2">
                <h3 className="flex min-w-0 items-baseline gap-2 text-[14px] font-semibold text-foreground">
                    {week.which !== "older" && <bdi>{t(week.which === "this" ? "orders.dateLabel.thisWeek" : "orders.dateLabel.lastWeek")}</bdi>}
                    <bdi className={cn(week.which !== "older" && "text-[12.5px] font-normal text-muted")}>{days}</bdi>
                </h3>
                <Money value={week.total} className="text-[14px] font-semibold text-foreground" />
            </header>
            <ul className="divide-y divide-[var(--card-border)]/60">
                {week.manual.map((expense) => (
                    <ExpenseRow key={expense.id} expense={expense} canEdit={canEdit} onEdit={onEdit} onDelete={onDelete} />
                ))}
                {week.auto.map((group) => <AutoRow key={group.key} group={group} />)}
            </ul>
        </section>
    );
}

function ExpenseRow({ expense, canEdit, onEdit, onDelete }: { expense: Expense } & Pick<ExpenseWeeksProps, "canEdit" | "onEdit" | "onDelete">) {
    const { t } = useLanguage();
    const categoryLabel = useExpenseCategoryLabel();
    const day = useLedgerDate();
    const kind = categoryLabel(expense.category);
    return (
        <li className="flex items-center gap-3 py-2.5">
            <Dot category={expense.category} />
            <div className="min-w-0 flex-1 text-left">
                <div className="truncate text-[14px] font-medium text-foreground"><bdi>{expense.description || kind}</bdi></div>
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
            {canEdit && (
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

/** A week of an integration's daily rows: one line, its days inside. They are read-only: the integration keeps them in step. */
function AutoRow({ group }: { group: AutoExpenseGroup }) {
    const { t } = useLanguage();
    const categoryLabel = useExpenseCategoryLabel();
    const day = useLedgerDate();
    const [open, setOpen] = useState(false);
    const name = group.source === META_ADS ? t("fin.exp.metaAds") : group.rows[0].description || categoryLabel(group.category);
    return (
        <li>
            <button
                type="button"
                aria-expanded={open}
                onClick={() => setOpen((v) => !v)}
                className="-mx-2 flex w-[calc(100%+1rem)] items-center gap-3 rounded-lg px-2 py-2.5 text-left transition-colors hover:bg-black/[0.03] dark:hover:bg-white/5"
            >
                <Dot category={group.category} />
                <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1">
                    <bdi className="text-[14px] font-medium text-foreground">{name}</bdi>
                    <span
                        className="rounded-md bg-black/5 px-1.5 py-0.5 text-[11px] font-medium text-muted dark:bg-white/10"
                        title={t("finances.expense.list.autoTip")}
                    >
                        {t("finances.expense.list.auto")}
                    </span>
                    <bdi className="text-[12px] text-muted">{t("fin.exp.autoDays", { n: formatWhole(group.rows.length), count: group.rows.length })}</bdi>
                </span>
                <Money value={group.total} className="text-[14px] font-semibold text-foreground" />
                <ChevronDown className={cn("size-4 shrink-0 text-muted transition-transform", open && "rotate-180")} aria-hidden="true" />
            </button>
            {open && (
                <ul className="mb-2 ms-[22px] space-y-1.5 border-s border-[var(--card-border)] ps-4">
                    {group.rows.map((row) => (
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

function Dot({ category }: { category: ExpenseCategory }) {
    return <span className="size-2.5 shrink-0 rounded-[3px]" style={{ background: EXPENSE_COLORS[category] }} aria-hidden="true" />;
}
