import { describe, expect, it } from "vitest";
import type { Expense } from "@/types/expense";
import { expenseTotals, expenseWeeks, recurringExpenses } from "./expense-ledger";

let n = 0;
const exp = (over: Partial<Expense>): Expense => ({
    id: `e${++n}`, category: "other", amount: 1000, description: null, expense_date: "2026-12-24", is_recurring: false, source: null, ...over,
}) as Expense;

const SATURDAY = 6;
const TODAY = "2026-12-24"; // Thursday; its week began on Saturday the 19th.

describe("expenseWeeks", () => {
    const DECEMBER = { startDate: "2026-11-28", endDate: TODAY };

    it("splits the ledger by Saturday weeks, newest first", () => {
        const weeks = expenseWeeks([
            exp({ expense_date: "2026-12-12", amount: 5 }),
            exp({ expense_date: "2026-12-19", amount: 7 }),
            exp({ expense_date: "2026-12-24", amount: 3 }),
            exp({ expense_date: "2026-11-30", amount: 2 }),
        ], DECEMBER, SATURDAY, TODAY);
        expect(weeks.map((w) => [w.name, w.from, w.to, w.total])).toEqual([
            ["this", "2026-12-19", "2026-12-24", 10],
            ["last", "2026-12-12", "2026-12-18", 5],
            [null, "2026-11-28", "2026-12-04", 2],
        ]);
    });

    it("names only the days counted when the period cuts a week, and leaves out rows of another period", () => {
        const rows = [exp({ amount: 3 }), exp({ expense_date: "2026-12-20", amount: 9 })];
        expect(expenseWeeks(rows, { startDate: TODAY, endDate: TODAY }, SATURDAY, TODAY)).toMatchObject([{ name: null, from: TODAY, to: TODAY, total: 3 }]);
        expect(expenseWeeks(rows, { startDate: "2026-12-01", endDate: "2026-12-21" }, SATURDAY, TODAY)).toMatchObject([{ name: "this", from: "2026-12-19", to: "2026-12-21", total: 9 }]);
    });

    it("folds the week's Meta ads and keeps every other payment on its own line", () => {
        const [week] = expenseWeeks([
            exp({ source: "meta_ads", category: "marketing", amount: 10 }),
            exp({ source: "meta_ads", category: "marketing", amount: 20, expense_date: "2026-12-23" }),
            exp({ source: "till", description: "Karrada: water", amount: 5 }),
            exp({ source: "till", description: "Karrada: cleaning", amount: 6 }),
            exp({ amount: 7 }),
        ], DECEMBER, SATURDAY, TODAY);
        expect(week.ads.map((e) => e.amount)).toEqual([10, 20]);
        expect(week.rows.map((e) => e.description)).toEqual(["Karrada: water", "Karrada: cleaning", null]);
        expect(week.total).toBe(48);
    });
});

describe("recurringExpenses", () => {
    it("lists a cost seen twice or marked by hand, whatever its capitals, the biggest first", () => {
        const rows = recurringExpenses([
            exp({ description: "Rent", amount: 100, is_recurring: true }),
            exp({ description: "tape ", amount: 200, expense_date: "2026-12-01" }),
            exp({ description: "Tape", amount: 300 }),
            exp({ description: "Once" }),
        ], (c) => c);
        expect(rows.map((r) => [r.description, r.occurrences, r.totalSpent, r.isFlagged, r.lastDate])).toEqual([
            ["tape ", 2, 500, false, "2026-12-24"],
            ["Rent", 1, 100, true, "2026-12-24"],
        ]);
    });
});

describe("expenseTotals", () => {
    it("names no top category when nothing was spent", () => {
        expect(expenseTotals([], [exp({ amount: 9 })], 7)).toMatchObject({ current: 0, prev: 9, topCategory: null, topShare: 0 });
    });
});
