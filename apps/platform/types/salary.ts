import type { InTransitProjection } from "@/lib/payroll-projection";
// =============================================
// SALARY MANAGEMENT TYPES
// =============================================

export interface RoleSalaryDefault {
    id: string;
    role: string;
    base_monthly_salary: number;
    per_order_bonus: number;
    created_at: string;
    updated_at: string;
}

export interface EmployeeSalaryConfig {
    id: string;
    employee_id: string;
    base_monthly_salary: number;
    per_order_bonus: number;
    use_role_defaults: boolean;
    created_at: string;
    updated_at: string;
}

export interface SalaryAdvance {
    id: string;
    employee_id: string;
    amount: number;
    reason?: string;
    created_by?: string;
    created_at: string;
    payroll_id?: string;
    is_deducted: boolean;
}

export interface SalaryPenalty {
    id: string;
    employee_id: string;
    amount: number;
    reason: string;
    created_by?: string;
    created_at: string;
    payroll_id?: string;
    is_applied: boolean;
}

export interface PerformanceBonus {
    id: string;
    employee_id: string;
    amount: number;
    reason?: string;
    created_by?: string;
    created_at: string;
    payroll_id?: string;
    is_applied: boolean;
    /** Set on a "still owed" row left by a part-paid payroll; counted as carried-in pay, not a bonus. */
    carried_from_payroll_id?: string | null;
}

export interface PayrollRecord {
    id: string;
    employee_id: string;
    period_start: string;
    period_end: string;
    base_salary: number;
    completed_orders_count: number;
    order_bonus: number;
    performance_bonuses_total: number;
    advances_deducted: number;
    penalties_deducted: number;
    absence_days: number;
    absence_deduction: number;
    gross_salary: number;
    /** Unpaid rest of earlier payrolls added to this net. */
    carried_in?: number;
    net_salary: number;
    /** What was handed over when less than net_salary; null/absent = paid in full. */
    amount_paid?: number | null;
    status: "pending" | "paid" | "voided";
    paid_at?: string;
    paid_by?: string;
    notes?: string;
    pdf_url?: string;
    payment_method?: "cash" | "zain_cash" | "qi_card";
    created_at: string;
}

/**
 * Breakdown of completed orders by quality bucket within a period.
 * Only `genuine` orders count toward the per-order bonus — replacements and
 * refunds/returns are excluded (they aren't net-new delivered revenue).
 */
export interface OrderBreakdown {
    /** All orders in `completed` status during the period (gross). */
    completedTotal: number;
    /** Net-new deliveries — drives the bonus. */
    genuine: number;
    /** Replacement orders (RPL-…) — excluded from bonus. */
    replacements: number;
    /** Refund / return orders — excluded from bonus. */
    refunds: number;
    /** genuine ÷ completedTotal (0 when no completed orders). */
    qualityScore: number;
}

/**
 * Counts of every order CREATED in the period, bucketed by fulfillment status.
 * Unlike `OrderBreakdown` (which only looks at delivered/`completed` orders), this
 * captures the whole pipeline so the payslip can show context: how many orders
 * came in, how many were cancelled, went unanswered, were rejected, etc.
 */
export interface OrderStatusBreakdown {
    /** All orders created in the period (any status). */
    total: number;
    /** status = completed (delivered + closed). */
    completed: number;
    /** status = in_transit (shipped, not yet closed). */
    inTransit: number;
    /** status = cancelled. */
    cancelled: number;
    /** status = rejected (refused at the door). */
    rejected: number;
    /** status = no_response (customer never answered). */
    noResponse: number;
    /** Active pipeline: new / contacted / confirmed / pending_checkout / suspended. */
    pending: number;
    /** Return/refund flow: return_pending / refund_delivered / refund_failed. */
    returns: number;
}

export type OrderBucket = "genuine" | "replacement" | "refund";

/** A single completed order, classified for the drill-down view. */
export interface CountedOrderDetail {
    id: string;
    orderId: string;
    customerName: string;
    status: string;
    bucket: OrderBucket;
    /** When the order was placed. */
    createdAt: string;
    /** When the order was marked completed — the date that placed it in this pay period. */
    completedAt: string | null;
    amount: number;
    /** Share of the per-order bonus this order pays: 1, or less for a partly refunded order. */
    share: number;
}

/** A return made after the payroll that paid for its order (advisory flag). */
export interface ReturnedAfterPayment {
    id: string;
    orderId: string;
    customerName: string;
    createdAt: string;
    status: string;
}

/** Computed (not stored) — live calculation before payroll is run */
export interface PayrollCalculation {
    employeeId: string;
    periodStart: string;
    periodEnd: string;
    baseSalary: number;
    /** Payable (genuine) order count — drives the bonus. */
    completedOrdersCount: number;
    /** Ids of those orders, stored with the payroll so none is paid twice. */
    orderIds: string[];
    /** How they were picked: every order of the store, or those this person moved last. */
    ordersCounted: "all" | "last_touched";
    /** How many of them were finished on days already paid, after that payroll ran. */
    lateOrders: number;
    /** Full completed-order breakdown for display. */
    orderBreakdown: OrderBreakdown;
    /** Whole-pipeline status breakdown of orders created in the period. */
    orderStatusBreakdown: OrderStatusBreakdown;
    orderBonus: number;
    pendingBonuses: PerformanceBonus[];
    performanceBonusesTotal: number;
    /** Still owed from part-paid earlier payrolls; added to net, not to gross. */
    carriedIn: number;
    pendingAdvances: SalaryAdvance[];
    advancesTotal: number;
    pendingPenalties: SalaryPenalty[];
    penaltiesTotal: number;
    absenceDays: number;
    absenceDeduction: number;
    grossSalary: number;
    netSalary: number;
    /** What-if: pay if every genuine order now in transit is completed. Not paid out. */
    inTransit: InTransitProjection;
}

/** Effective rate for an employee (resolved from config or role defaults) */
export interface EffectiveSalaryRate {
    baseMonthlySalary: number;
    perOrderBonus: number;
    source: "employee_config" | "role_default" | "none";
}

/** A paid payroll record that overlaps the current period — used for duplicate guard */
export interface OverlappingPayroll {
    id: string;
    period_start: string;
    period_end: string;
    net_salary: number;
    /** What was handed over when less than net_salary; null = paid in full. */
    amount_paid: number | null;
    paid_at: string;
    /** true = fully covers the employee's current period (scenario A) */
    fullyCovered: boolean;
}

/** Employee payroll data for the salaries tab */
export interface EmployeePayrollData {
    employee: {
        id: string;
        displayName: string | null;
        email: string;
        role: string;
        avatarUrl: string | null;
        isActive: boolean;
    };
    effectiveRate: EffectiveSalaryRate;
    calculation: PayrollCalculation;
    lastPayrollDate: string | null;
    overlappingPayroll: OverlappingPayroll | null;
    /** Per-order detail for the drill-down modal. */
    orderDetails: CountedOrderDetail[];
    /** Returns made after the payroll that paid for their order (advisory). */
    returnedAfterPayment: ReturnedAfterPayment[];
    /** Orders now with the courier that would pay this person. */
    inTransitOrderIds: string[];
}
