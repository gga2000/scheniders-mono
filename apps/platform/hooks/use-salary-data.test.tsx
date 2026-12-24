// Payroll reads are scoped to the current store, a failed read never shows a smaller
// salary, and a write refreshes the period (or reports its error).

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, renderHook, waitFor, act } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";

type Result = { data: unknown; error: { message: string } | null };
type Call = { table: string; op: string; filters: Array<[string, unknown]> };

const TENANT = "tenant-a";
let tables: Record<string, Result>;
let calls: Call[];

/** A Supabase query builder stand-in: records filters and resolves to the table's canned result. */
function builder(table: string) {
    const call: Call = { table, op: "select", filters: [] };
    calls.push(call);
    const chain = {
        select: () => chain,
        insert: () => { call.op = "insert"; return chain; },
        delete: () => { call.op = "delete"; return chain; },
        eq: (col: string, val: unknown) => { call.filters.push([col, val]); return chain; },
        in: (col: string, val: unknown) => { call.filters.push([col, val]); return chain; },
        is: (col: string, val: unknown) => { call.filters.push([col, val]); return chain; },
        or: () => chain,
        gte: () => chain,
        lte: () => chain,
        order: () => chain,
        range: () => chain,
        then: (resolve: (r: Result) => unknown, reject: (e: unknown) => unknown) =>
            Promise.resolve(call.op === "select" ? (tables[table] ?? { data: [], error: null }) : (tables[`${table}:${call.op}`] ?? { data: null, error: null })).then(resolve, reject),
    };
    return chain;
}

const facts = { settled: {}, late: {}, returned: {}, till_days: {} };
vi.mock("@/lib/supabase", () => ({
    supabase: { from: (table: string) => builder(table), rpc: async () => ({ data: facts, error: null }) },
}));
vi.mock("@/components/auth/auth-provider", () => ({ useAuth: () => ({ tenantId: TENANT }) }));

import { useSalaries } from "./use-salaries";
import { useSalaryDeductions } from "./use-salary-deductions";

function wrapper() {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    return ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

beforeEach(() => {
    calls = [];
    tables = {
        tenant_members: { data: [{ user_id: "u1", role: "employee", joined_at: null, invited_at: "2026-01-05T09:00:00Z" }], error: null },
        user_profiles: { data: [{ id: "u1", email: "a@x.iq", display_name: "Ahmed", role: "admin", avatar_url: null, is_active: true }], error: null },
    };
});
afterEach(cleanup);

describe("useSalaries", () => {
    it("filters every payroll read by the current store and uses the member's role in that store", async () => {
        const { result } = renderHook(() => useSalaries("2026-10-01", "2026-10-31"), { wrapper: wrapper() });
        await waitFor(() => expect(result.current.isLoading).toBe(false));
        expect(result.current.failed).toBe(false);
        expect(result.current.employeePayrollData.map((d) => d.employee.role)).toEqual(["employee"]);
        const unscoped = calls.filter((c) => c.table !== "user_profiles" && !c.filters.some(([col, v]) => col === "tenant_id" && v === TENANT));
        expect(unscoped).toEqual([]);
        // A trashed or test order earns no bonus.
        expect(calls.find((c) => c.table === "orders")?.filters).toContainEqual(["deleted_at", null]);
        // Profiles are read for this store's members only.
        expect(calls.find((c) => c.table === "user_profiles")?.filters).toContainEqual(["id", ["u1"]]);
    });

    it("pays a new hire from the join day, and a quiet period never books a debt (board P1, P2)", async () => {
        // Joined 20 Oct 12:30 Baghdad; 600,000 a month. 20-31 Oct is 11 of October's 27 working days.
        tables.tenant_members = { data: [{ user_id: "u1", role: "employee", joined_at: "2026-10-20T09:30:00Z", invited_at: "2026-10-18T09:00:00Z" }], error: null };
        tables.employee_salary_configs = { data: [{ employee_id: "u1", base_monthly_salary: 600_000, per_order_bonus: 0, use_role_defaults: false }], error: null };
        const { result } = renderHook(() => useSalaries("2026-10-01", "2026-10-31"), { wrapper: wrapper() });
        await waitFor(() => expect(result.current.employeePayrollData).toHaveLength(1));
        const calc = result.current.employeePayrollData[0].calculation;
        expect(calc.periodStart).toBe("2026-10-20");
        expect(calc.baseSalary).toBe(Math.round(600_000 * 11 / 27));
        // No activity logged: every working day counts as absent, but the deduction stops at the base.
        expect(calc.absenceDays).toBe(11);
        expect(calc.absenceDeduction).toBe(calc.baseSalary);
        expect(calc.netSalary).toBe(0);
    });

    it("fails the load instead of under-counting when an order page fails", async () => {
        tables.orders = { data: null, error: { message: "timeout" } };
        const { result } = renderHook(() => useSalaries("2026-10-01", "2026-10-31"), { wrapper: wrapper() });
        await waitFor(() => expect(result.current.failed).toBe(true));
        expect(result.current.employeePayrollData).toEqual([]);
    });
});

describe("useSalaryDeductions", () => {
    it("returns the database error from a failed write", async () => {
        tables["salary_advances:insert"] = { data: null, error: { message: "denied" } };
        const { result } = renderHook(() => useSalaryDeductions(), { wrapper: wrapper() });
        await waitFor(() => expect(result.current.isLoading).toBe(false));
        let outcome: { error: string | null } = { error: null };
        await act(async () => { outcome = await result.current.addAdvance("u1", 5000); });
        expect(outcome.error).toBe("denied");
    });

    it("refetches after a saved write", async () => {
        const { result } = renderHook(() => useSalaryDeductions(), { wrapper: wrapper() });
        await waitFor(() => expect(result.current.isLoading).toBe(false));
        const readsBefore = calls.filter((c) => c.table === "salary_advances" && c.op === "select").length;
        await act(async () => { await result.current.addAdvance("u1", 5000); });
        const readsAfter = calls.filter((c) => c.table === "salary_advances" && c.op === "select").length;
        expect(readsAfter).toBe(readsBefore + 1);
        const insert = calls.find((c) => c.table === "salary_advances" && c.op === "insert");
        expect(insert).toBeTruthy();
    });
});
