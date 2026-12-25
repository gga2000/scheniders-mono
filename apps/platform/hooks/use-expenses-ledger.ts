"use client";

import { useEffect, useMemo, useState } from "react";
import { useExpenses } from "@/hooks/use-expenses";
import { usePermission } from "@/hooks/use-permission";
import { PERMISSIONS } from "@/lib/permissions";
import { useLanguage } from "@/hooks/use-language";
import { useExpenseCategoryLabel } from "@/hooks/use-expense-category-label";
import { useAuth } from "@/components/auth/auth-provider";
import { readExpenses } from "@/lib/finance/read-expenses";
import { expenseTotals, recurringExpenses } from "@/lib/finance/expense-ledger";
import { isAutoExpense, type Expense } from "@/types/expense";
import type { ExpenseFormData } from "@/components/finances/expense-form-modal";
import { noFormula } from "@/lib/customer-csv";
import { baghdadDayKey } from "@/lib/order-window";

interface LedgerRange {
    period: { start: Date; end: Date };
    comparePeriod: { start: Date; end: Date } | null;
    dateRangeStrings: { startDate: string; endDate: string };
}

function diffDays(a: Date, b: Date): number {
    return Math.max(1, Math.ceil((b.getTime() - a.getTime()) / (24 * 60 * 60 * 1000)));
}

/**
 * The expenses of a period with their totals, and what a member can do to them:
 * add, edit, delete and export. Shared by the Finances page's Expenses tab and
 * the Advanced one, which draw the same ledger differently.
 */
export function useExpensesLedger({ period, comparePeriod, dateRangeStrings }: LedgerRange) {
    const { t } = useLanguage();
    const { tenantId } = useAuth();
    const categoryLabel = useExpenseCategoryLabel();
    const { can } = usePermission();
    const { expenses, loading, addExpense, updateExpense, deleteExpense } = useExpenses(dateRangeStrings);

    const [prevExpenses, setPrevExpenses] = useState<Expense[]>([]);
    const [modalOpen, setModalOpen] = useState(false);
    const [editing, setEditing] = useState<Expense | null>(null);

    // Fetch previous-period expenses for comparison
    const prevStartDay = comparePeriod ? baghdadDayKey(comparePeriod.start) : null;
    const prevEndDay = comparePeriod ? baghdadDayKey(comparePeriod.end) : null;
    useEffect(() => {
        if (!tenantId || !prevStartDay || !prevEndDay) return;
        let cancelled = false;
        readExpenses(tenantId, { startDate: prevStartDay, endDate: prevEndDay }).then(
            (rows) => { if (!cancelled) setPrevExpenses(rows); },
            (err: unknown) => {
                console.error("Error fetching the previous period's expenses:", err);
                // Nothing to compare with, rather than another period's rows.
                if (!cancelled) setPrevExpenses([]);
            },
        );
        return () => { cancelled = true; };
    }, [tenantId, prevStartDay, prevEndDay]);

    const totals = useMemo(
        () => expenseTotals(expenses, prevStartDay ? prevExpenses : [], diffDays(period.start, period.end)),
        [expenses, prevExpenses, prevStartDay, period.start, period.end],
    );
    const recurring = useMemo(() => recurringExpenses(expenses, categoryLabel), [expenses, categoryLabel]);

    const openAdd = () => { setEditing(null); setModalOpen(true); };
    const openEdit = (expense: Expense) => {
        if (isAutoExpense(expense)) return;
        setEditing(expense);
        setModalOpen(true);
    };
    const closeForm = () => { setModalOpen(false); setEditing(null); };

    const submit = async (data: ExpenseFormData) => {
        const saved = editing ? await updateExpense(editing.id, data) : (await addExpense(data)) !== null;
        // Throwing keeps the form open with what was typed; the hook already showed the error.
        if (!saved) throw new Error(t("finances.expense.saveFailed"));
        closeForm();
    };

    const remove = async (id: string) => {
        if (expenses.some((e) => e.id === id && isAutoExpense(e))) return;
        if (!confirm(t("finances.expense.confirmDelete"))) return;
        await deleteExpense(id);
    };

    const exportCsv = () => {
        const rows = [
            [
                t("finances.expense.csv.date"), t("finances.expense.csv.category"),
                t("finances.expense.csv.description"), t("finances.expense.csv.amount"),
                t("finances.expense.csv.recurring"), t("finances.expense.csv.notes"),
            ],
            ...expenses.map((e) => [
                e.expense_date,
                categoryLabel(e.category),
                noFormula(e.description),
                e.amount.toString(),
                e.is_recurring ? t("finances.expense.csv.yes") : t("finances.expense.csv.no"),
                noFormula(e.notes).replace(/[\n\r]/g, " "),
            ]),
        ];
        const csv = rows
            .map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(","))
            .join("\n");
        const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `expenses_${dateRangeStrings.startDate}_to_${dateRangeStrings.endDate}.csv`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
    };

    return {
        expenses, loading, totals, recurring,
        canEdit: can(PERMISSIONS.EDIT_FINANCIALS),
        form: { isOpen: modalOpen, expense: editing, onClose: closeForm, onSubmit: submit },
        openAdd, openEdit, remove, exportCsv,
    };
}
