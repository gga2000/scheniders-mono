import { describe, expect, it } from "vitest";
import { payrollTotals } from "./payroll-totals";
import { payrollEmployees } from "../stories/payroll-fixtures";
import type { CountedOrderDetail, EmployeePayrollData, OrderBucket } from "@/types/salary";

const order = (id: string, bucket: OrderBucket = "genuine"): CountedOrderDetail => ({
    id, orderId: id, customerName: "-", status: "completed", bucket, createdAt: "2026-10-01T00:00:00Z", completedAt: "2026-10-02T00:00:00Z", amount: 1, share: 1,
});
const [a, b] = payrollEmployees;

describe("payrollTotals", () => {
    it("adds up only the members it is given, so a hidden one is out of the total (PT-8)", () => {
        expect(payrollTotals([a, b]).totalDue).toBe(a.calculation.netSalary + b.calculation.netSalary);
        expect(payrollTotals([b]).totalDue).toBe(b.calculation.netSalary);
        expect(payrollTotals([b]).totalProjected).toBe(b.calculation.inTransit.projectedNet);
        expect(payrollTotals([]).totalDue).toBe(0);
    });

    it("a member whose period is already paid is owed nothing", () => {
        const paid: EmployeePayrollData = {
            ...a, overlappingPayroll: { id: "r", period_start: "2026-10-01", period_end: "2026-10-31", net_salary: 1, amount_paid: null, paid_at: "2026-10-31T00:00:00Z", fullyCovered: true },
        };
        expect(payrollTotals([paid, b]).totalDue).toBe(b.calculation.netSalary);
    });

    it("counts an order on several cards once (PT-18)", () => {
        const totals = payrollTotals([
            { ...a, orderDetails: [order("1"), order("2", "refund")], inTransitOrderIds: ["8", "9"] },
            { ...b, orderDetails: [order("1"), order("3", "replacement"), order("4")], inTransitOrderIds: ["9"] },
        ]);
        expect(totals.breakdown).toEqual({ completedTotal: 4, genuine: 2, replacements: 1, refunds: 1, qualityScore: 0.5 });
        expect(totals.inTransitOrders).toBe(2);
    });
});
