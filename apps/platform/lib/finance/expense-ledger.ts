import { addDaysToDayKey, baghdadDayKey } from "@/lib/order-window";
import { weekday } from "@/lib/orders/date-presets";
import type { DayRange } from "@/lib/finance/summary-read";
import { META_EXPENSE_SOURCE } from "@/lib/meta-ads-expenses";
import { EXPENSE_CATEGORIES, type Expense, type ExpenseCategory } from "@/types/expense";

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

export interface ExpenseWeek {
    /** The days counted, inclusive: a week the period cuts starts or ends where the period does. */
    from: string;
    to: string;
    /** Said only when the period starts no later than the week, so the name fits what is counted. */
    name: "this" | "last" | null;
    total: number;
    /** What Meta ads posted, one row a day, newest first: the page folds them into one line. */
    ads: Expense[];
    /**
     * Every other cost, newest first: typed by hand, or a single payment
     * written for the merchant (from a till, to an offer partner), which keeps
     * its own line and its own words.
     */
    rows: Expense[];
}

/** The ledger by week, newest first. Weeks with nothing in them are left out. */
export function expenseWeeks(expenses: readonly Expense[], days: DayRange, weekStart: number, today: string = baghdadDayKey()): ExpenseWeek[] {
    const startOf = (day: string) => addDaysToDayKey(day, -((weekday(day) - weekStart + 7) % 7));
    const thisWeek = startOf(today);
    const lastWeek = addDaysToDayKey(thisWeek, -7);
    const weeks = new Map<string, ExpenseWeek>();
    const newestFirst = expenses
        // A period just picked keeps the last one's rows until its own are read.
        .filter((e) => e.expense_date >= days.startDate && e.expense_date <= days.endDate)
        .sort((a, b) => b.expense_date.localeCompare(a.expense_date));
    for (const e of newestFirst) {
        const start = startOf(e.expense_date);
        let week = weeks.get(start);
        if (!week) {
            const end = addDaysToDayKey(start, 6);
            const whole = start >= days.startDate;
            week = {
                from: whole ? start : days.startDate,
                to: end <= days.endDate ? end : days.endDate,
                name: !whole ? null : start === thisWeek ? "this" : start === lastWeek ? "last" : null,
                total: 0, ads: [], rows: [],
            };
            weeks.set(start, week);
        }
        week.total += e.amount;
        (e.source === META_EXPENSE_SOURCE ? week.ads : week.rows).push(e);
    }
    return [...weeks.values()];
}
