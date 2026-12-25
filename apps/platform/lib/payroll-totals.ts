import type { EmployeePayrollData, OrderBreakdown } from "@/types/salary";

export interface PayrollTotals {
    /** Net pay still to hand over to these members. */
    totalDue: number;
    /** What-if: total due when every order now in transit is completed. */
    totalProjected: number;
    /** Distinct in-transit orders behind that what-if. */
    inTransitOrders: number;
    /** The distinct completed orders on these members' cards. */
    breakdown: OrderBreakdown;
}

/** Whether a member has money to be handed over now: what "Pay all" pays. */
export function isPayable(row: Pick<EmployeePayrollData, "calculation" | "overlappingPayroll">): boolean {
    return row.calculation.netSalary > 0 && !row.overlappingPayroll?.fullyCovered;
}

/** Totals for the members on screen: the same people "Pay all" would pay, without the hidden ones. */
export function payrollTotals(rows: readonly EmployeePayrollData[]): PayrollTotals {
    const unpaid = rows.filter((row) => !row.overlappingPayroll?.fullyCovered);
    const orders = new Map(rows.flatMap((row) => row.orderDetails.map((order) => [order.id, order.bucket] as const)));
    const count = (bucket: string) => [...orders.values()].filter((b) => b === bucket).length;
    const genuine = count("genuine");
    return {
        totalDue: unpaid.reduce((sum, row) => sum + row.calculation.netSalary, 0),
        totalProjected: unpaid.reduce((sum, row) => sum + row.calculation.inTransit.projectedNet, 0),
        inTransitOrders: new Set(unpaid.flatMap((row) => row.inTransitOrderIds)).size,
        breakdown: {
            completedTotal: orders.size,
            genuine,
            replacements: count("replacement"),
            refunds: count("refund"),
            qualityScore: orders.size > 0 ? genuine / orders.size : 0,
        },
    };
}
