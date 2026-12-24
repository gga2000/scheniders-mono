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
    it("splits the ledger by Saturday weeks, newest first, and ends this week today", () => {
        const weeks = expenseWeeks([
            exp({ expense_date: "2026-12-12", amount: 5 }),
            exp({ expense_date: "2026-12-19", amount: 7 }),
            exp({ expense_date: "2026-12-24", amount: 3 }),
            exp({ expense_date: "2026-11-30", amount: 2 }),
        ], SATURDAY, TODAY);
        expect(weeks.map((w) => [w.which, w.from, w.to, w.total])).toEqual([
            ["this", "2026-12-19", "2026-12-24", 10],
            ["last", "2026-12-12", "2026-12-18", 5],
            ["older", "2026-11-28", "2026-12-04", 2],
        ]);
    });

    it("folds what one integration wrote in a week into one line and keeps typed rows apart", () => {
        const [week] = expenseWeeks([
            exp({ source: "meta_ads", category: "ads" as Expense["category"], amount: 10 }),
            exp({ source: "meta_ads", category: "ads" as Expense["category"], amount: 20 }),
            exp({ amount: 5 }),
        ], SATURDAY, TODAY);
        expect(week.auto.map((g) => [g.source, g.total, g.rows.length])).toEqual([["meta_ads", 30, 2]]);
        expect(week.manual.map((e) => e.amount)).toEqual([5]);
        expect(week.total).toBe(35);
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
