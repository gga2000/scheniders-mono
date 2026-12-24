// What a payroll pays for: completed orders not yet paid to that person, whatever
// day they were finished (money audit round 1, PT-4, 5, 9, 10, 12, 13).

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { hasEq, resetRecording, respond, type RecordedQuery } from "@/lib/__fixtures__/recording-supabase";

vi.mock("@/lib/supabase", async () => (await import("@/lib/__fixtures__/recording-supabase")).recordingSupabaseModule());
vi.mock("@/components/auth/auth-provider", () => ({ useAuth: () => ({ tenantId: "t1" }) }));

import { useSalaries, type OrderAttributionMode, type PeriodMode } from "./use-salaries";

const order = (id: string, over: Record<string, unknown> = {}) => ({
    id, created_at: "2026-11-01T09:00:00Z", completed_at: "2026-12-23T09:00:00Z", order_id: `#${id}`, customer_name: null, status: "completed",
    is_replacement: false, is_return: false, price: 10_000, sequence_number: null, refund_status: "none", refunded_amount: 0, ...over,
});

let completed: ReturnType<typeof order>[];
let onTheRoad: ReturnType<typeof order>[];
let returns: Record<string, unknown>[];
let history: Record<string, unknown>[];
let paidInWindow: Record<string, unknown>[];
let baseSalary: number;
let facts: Record<string, Record<string, string[]>>;
let factsError: { code: string; message: string } | null;

const opArgs = (q: RecordedQuery, op: string, column: string) => q.ops.find((o) => o.op === op && o.args[0] === column)?.args[1];

function answer(q: RecordedQuery): unknown[] {
    switch (q.target) {
        case "tenant_members": return ["u1", "u2"].map((id) => ({ user_id: id, role: "employee", joined_at: null, invited_at: "2026-01-05T09:00:00Z" }));
        case "user_profiles": return [
            { id: "u1", email: "a@x.iq", display_name: "Ahmed", role: "employee", avatar_url: null, is_active: true },
            { id: "u2", email: "n@x.iq", display_name: "Noor", role: "employee", avatar_url: null, is_active: true },
        ];
        case "employee_salary_configs": return [{ employee_id: "u1", base_monthly_salary: baseSalary, per_order_bonus: 550, use_role_defaults: false }];
        case "payroll_records": return opArgs(q, "lte", "period_start") ? paidInWindow : [{ employee_id: "u1", period_end: "2026-12-21" }];
        case "order_status_history": {
            const ids = opArgs(q, "in", "order_id") as string[] | undefined;
            return history.filter((h) => (ids ? ids.includes(String(h.order_id)) : h.recent !== false));
        }
        case "orders": {
            if (hasEq(q, "is_return", true)) return returns;
            if (opArgs(q, "in", "status")) return onTheRoad;
            const ids = opArgs(q, "in", "id") as string[] | undefined;
            if (ids) return completed.filter((o) => ids.includes(o.id));
            return hasEq(q, "status", "completed") ? completed.filter((o) => String(o.completed_at) >= "2026-12-20") : [];
        }
        default: return [];
    }
}

beforeEach(() => {
    resetRecording();
    completed = []; onTheRoad = []; returns = []; history = []; paidInWindow = []; baseSalary = 0; factsError = null;
    facts = { settled: {}, late: {}, returned: {}, till_days: {} };
    respond((q) => (q.kind === "rpc" ? { data: factsError ? null : facts, error: factsError } : { data: answer(q), error: null }));
});
afterEach(cleanup);

async function card(attribution: OrderAttributionMode = "all", mode: PeriodMode = "since_last", start = "2026-09-25", end = "2026-12-24") {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
    const { result } = renderHook(() => useSalaries(start, end, attribution, undefined, mode), { wrapper });
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.failed).toBe(false);
    return result.current.employeePayrollData[0];
}

describe("useSalaries with the list of paid orders", () => {
    it("an order completed again after it was paid is not paid twice (PT-10)", async () => {
        completed = [order("new"), order("paid")];
        facts.settled = { u1: ["paid"] };
        const { calculation } = await card();
        expect(calculation.orderIds).toEqual(["new"]);
        expect(calculation.completedOrdersCount).toBe(1);
        expect(calculation.orderBonus).toBe(550);
        expect(calculation.ordersCounted).toBe("all");
    });

    it("an order finished on payday after the payroll ran is paid with the next one (PT-5)", async () => {
        completed = [order("new"), order("late", { completed_at: "2026-12-21T15:00:00Z" }), order("late-refund", { completed_at: "2026-12-21T15:00:00Z", refund_status: "refunded" })];
        facts.late = { u1: ["late", "late-refund"] };
        const { calculation } = await card();
        expect(new Set(calculation.orderIds)).toEqual(new Set(["new", "late"]));
        expect(calculation.lateOrders).toBe(1);
        expect(calculation.orderBonus).toBe(1100);
    });

    it("a custom period counts its own days only", async () => {
        completed = [order("new"), order("late", { completed_at: "2026-12-21T15:00:00Z" })];
        facts.late = { u1: ["late"] };
        expect((await card("all", "custom", "2026-12-22", "2026-12-24")).calculation.orderIds).toEqual(["new"]);
    });

    it("a paid period keeps showing the orders it paid, and what was handed over (PT-14)", async () => {
        completed = [order("paid")];
        facts.settled = { u1: ["paid"] };
        paidInWindow = [{ id: "r1", employee_id: "u1", period_start: "2026-12-22", period_end: "2026-12-24", net_salary: 550, amount_paid: 0, paid_at: "2026-12-24T09:00:00Z" }];
        const row = await card("all", "custom", "2026-12-22", "2026-12-24");
        expect(row.calculation.completedOrdersCount).toBe(1);
        expect(row.overlappingPayroll).toMatchObject({ fullyCovered: true, amount_paid: 0 });
    });

    it("the in-transit projection leaves out refunds and orders already paid (PT-9)", async () => {
        onTheRoad = [order("a", { status: "in_transit" }), order("b", { status: "delivered" }), order("c", { status: "delivered", refund_status: "pending" }), order("d", { status: "delivered", refund_status: "partial", refunded_amount: 5_000 })];
        facts.settled = { u1: ["b"] };
        const row = await card();
        expect(row.inTransitOrderIds).toEqual(["a", "d"]);
        expect(row.calculation.inTransit).toEqual({ orders: 2, extraOrderBonus: 825, projectedNet: 825 });
    });

    it("lists only returns made after the payroll that paid the order (PT-13)", async () => {
        returns = ["r1", "r2"].map((id) => ({ id, created_at: "2026-12-10T09:00:00Z", order_id: `RTN-${id}`, customer_name: null, status: "refunded", original_order_id: `o-${id}` }));
        facts.returned = { u1: ["r2"] };
        expect((await card()).returnedAfterPayment.map((r) => r.id)).toEqual(["r2"]);
    });

    it("a day at the till is a day present (PT-12)", async () => {
        baseSalary = 600_000;
        facts.till_days = { u1: ["2026-12-22", "2026-12-23", "2026-12-01"] };
        // 22, 23 and 24 December are working days.
        expect((await card()).calculation.absenceDays).toBe(1);
    });

    it("credits by the full status history, also for orders on the road since before the window (PT-4)", async () => {
        completed = [order("mine"), order("hers"), order("nobody")];
        onTheRoad = [order("old", { status: "in_transit" })];
        history = [
            { order_id: "old", from_status: "confirmed", changed_by: "Ahmed", recent: false },
            { order_id: "mine", from_status: "new", changed_by: "Ahmed" },
            { order_id: "mine", from_status: "in_transit", changed_by: "System" },
            { order_id: "hers", from_status: "new", changed_by: "Noor" },
        ];
        const row = await card("last_touched");
        expect(row.calculation.orderIds).toEqual(["mine"]);
        expect(row.calculation.ordersCounted).toBe("last_touched");
        expect(row.inTransitOrderIds).toEqual(["old"]);
    });

    it("counts by period while the database function is not there yet", async () => {
        completed = [order("new")];
        factsError = { code: "PGRST202", message: "not found" };
        expect((await card()).calculation.orderIds).toEqual(["new"]);
    });
});
