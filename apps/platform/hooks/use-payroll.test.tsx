import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, renderHook } from "@testing-library/react";
import { queriesOn, resetRecording, respond } from "@/lib/__fixtures__/recording-supabase";
import { payrollEmployees } from "../stories/payroll-fixtures";

vi.mock("@/lib/supabase", async () => (await import("@/lib/__fixtures__/recording-supabase")).recordingSupabaseModule());
vi.mock("@/components/auth/auth-provider", () => ({ useAuth: () => ({ tenantId: "t1" }) }));

import { PAYROLL_ORDERS_CHANGED, usePayroll } from "./use-payroll";

const calculation = { ...payrollEmployees[0].calculation, orderIds: ["o1", "o2"], completedOrdersCount: 2 };

async function pay() {
    const { result } = renderHook(() => usePayroll());
    let answer: Awaited<ReturnType<typeof result.current.runPayroll>> | undefined;
    await act(async () => { answer = await result.current.runPayroll(calculation); });
    return answer;
}

afterEach(() => { cleanup(); resetRecording(); });

describe("runPayroll", () => {
    it("sends the orders it pays for (PT-5, PT-10)", async () => {
        respond(() => ({ data: { id: "r1" }, error: null }));
        expect((await pay())?.error).toBeNull();
        expect(queriesOn("run_payroll")).toHaveLength(1);
        expect(queriesOn("run_payroll")[0].rpcArgs).toMatchObject({ p_order_ids: ["o1", "o2"], p_orders_counted: "all", p_completed_orders_count: 2 });
    });

    it("reports orders that changed since the page loaded, without paying another way", async () => {
        respond(() => ({ data: null, error: { code: PAYROLL_ORDERS_CHANGED, message: "payroll_orders_changed" } }));
        expect((await pay())?.errorCode).toBe(PAYROLL_ORDERS_CHANGED);
        expect(queriesOn("run_payroll")).toHaveLength(1);
    });

    it("still pays by period while run_payroll does not take the list yet", async () => {
        respond((q) => (q.rpcArgs?.p_order_ids ? { data: null, error: { code: "PGRST202", message: "not found" } } : { data: { id: "r1" }, error: null }));
        expect((await pay())?.error).toBeNull();
        expect(queriesOn("run_payroll")).toHaveLength(2);
    });
});
