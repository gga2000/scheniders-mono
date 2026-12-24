import { addDaysToDayKey, baghdadDayKey } from "@/lib/order-window";
import { weekday } from "@/lib/orders/date-presets";
import { EXPENSE_CATEGORIES, isAutoExpense, type Expense, type ExpenseCategory } from "@/types/expense";

export interface CategoryTotal {
    category: ExpenseCategory;
    amount: number;
}

export interface ExpenseTotals {
    current: number;
    prev: number;
    dailyAvg: number;
    byCategory: Record<ExpenseCategory, number>;
    /** Every category, the biggest spend first. */
    sortedCategories: CategoryTotal[];
    topCategory: CategoryTotal | null;
    /** The top category's share of the spend, 0 to 100. */
    topShare: number;
    count: number;
    days: number;
}

export function expenseTotals(expenses: readonly Expense[], previous: readonly Expense[], days: number): ExpenseTotals {
    const byCategory = Object.fromEntries(EXPENSE_CATEGORIES.map((c) => [c, 0])) as Record<ExpenseCategory, number>;
    for (const e of expenses) byCategory[e.category] += e.amount;
    const current = expenses.reduce((sum, e) => sum + e.amount, 0);
    const sortedCategories = EXPENSE_CATEGORIES
        .map((category) => ({ category, amount: byCategory[category] }))
        .sort((a, b) => b.amount - a.amount);
    const top = sortedCategories[0].amount > 0 ? sortedCategories[0] : null;
    return {
        current,
        prev: previous.reduce((sum, e) => sum + e.amount, 0),
        dailyAvg: current / days,
        byCategory,
        sortedCategories,
        topCategory: top,
        topShare: top && current > 0 ? (top.amount / current) * 100 : 0,
        count: expenses.length,
        days,
    };
}

export interface RecurringExpense {
    key: string;
    description: string;
    category: ExpenseCategory;
    occurrences: number;
    totalSpent: number;
    lastDate: string;
    /** Marked as repeating by hand, rather than seen twice or more. */
    isFlagged: boolean;
}

/** Costs marked as repeating, or seen at least twice with the same name, the biggest first. */
export function recurringExpenses(expenses: readonly Expense[], categoryLabel: (category: ExpenseCategory) => string): RecurringExpense[] {
    const groups = new Map<string, RecurringExpense>();
    for (const e of expenses) {
        const description = e.description || categoryLabel(e.category);
        const key = `${e.category}::${description.trim().toLowerCase()}`;
        const group = groups.get(key);
        if (!group) {
            groups.set(key, {
                key, description, category: e.category,
                occurrences: 1, totalSpent: e.amount, lastDate: e.expense_date, isFlagged: e.is_recurring,
            });
            continue;
        }
        group.occurrences += 1;
        group.totalSpent += e.amount;
        if (e.expense_date > group.lastDate) group.lastDate = e.expense_date;
        if (e.is_recurring) group.isFlagged = true;
    }
    return [...groups.values()]
        .filter((g) => g.isFlagged || g.occurrences >= 2)
        .sort((a, b) => b.totalSpent - a.totalSpent);
}

/** The rows one integration wrote in a week, shown as a single line that opens. */
export interface AutoExpenseGroup {
    key: string;
    source: string;
    category: ExpenseCategory;
    total: number;
    /** Newest first. */
    rows: Expense[];
}

export interface ExpenseWeek {
    /** Inclusive Baghdad days; `to` never runs past today for the current week. */
    from: string;
    to: string;
    which: "this" | "last" | "older";
    total: number;
    auto: AutoExpenseGroup[];
    /** Rows typed by hand, newest first. */
    manual: Expense[];
}

/** The ledger by week, newest first. Weeks with nothing in them are left out. */
export function expenseWeeks(expenses: readonly Expense[], weekStart: number, today: string = baghdadDayKey()): ExpenseWeek[] {
    const startOf = (day: string) => addDaysToDayKey(day, -((weekday(day) - weekStart + 7) % 7));
    const thisWeek = startOf(today);
    const lastWeek = addDaysToDayKey(thisWeek, -7);
    const weeks = new Map<string, ExpenseWeek>();
    const newestFirst = [...expenses].sort((a, b) => b.expense_date.localeCompare(a.expense_date));
    for (const e of newestFirst) {
        const from = startOf(e.expense_date);
        let week = weeks.get(from);
        if (!week) {
            const end = addDaysToDayKey(from, 6);
            week = {
                from,
                to: from === thisWeek && end > today ? today : end,
                which: from === thisWeek ? "this" : from === lastWeek ? "last" : "older",
                total: 0, auto: [], manual: [],
            };
            weeks.set(from, week);
        }
        week.total += e.amount;
        if (!isAutoExpense(e)) {
            week.manual.push(e);
            continue;
        }
        const source = e.source ?? "";
        const key = `${source}::${e.category}`;
        const group = week.auto.find((g) => g.key === key);
        if (group) {
            group.total += e.amount;
            group.rows.push(e);
        } else {
            week.auto.push({ key, source, category: e.category, total: e.amount, rows: [e] });
        }
    }
    return [...weeks.values()];
}
