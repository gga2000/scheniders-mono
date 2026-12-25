"use client";

import { useCallback, useMemo } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/components/auth/auth-provider";
import { addDaysToDayKey, baghdadDayStart, toBaghdadDayKey } from "@/lib/order-window";
import { IN_TRANSIT_STATUSES, projectInTransit } from "@/lib/payroll-projection";
import { fetchPayrollOrderFacts, NO_PAYROLL_ORDER_FACTS, type PayrollOrderFacts } from "@/lib/payroll-order-facts";
import { lastTouchedBy, type OrderStatusChange } from "@/lib/payroll-order-credit";
import { payrollKeys } from "@/hooks/payroll-query-keys";
import type {
    EmployeePayrollData,
    PayrollCalculation,
    SalaryAdvance,
    SalaryPenalty,
    PerformanceBonus,
    EffectiveSalaryRate,
    OrderBreakdown,
    OrderStatusBreakdown,
    OrderBucket,
    CountedOrderDetail,
    ReturnedAfterPayment,
} from "@/types/salary";

/** An order row with the fields needed to decide what it pays. */
interface PayOrderRow {
    id: string;
    created_at: string;
    /** When the order entered `completed` status (set by the DB trigger). Drives payroll period bucketing. */
    completed_at: string | null;
    order_id: string;
    customer_name: string | null;
    status: string;
    is_replacement: boolean | null;
    is_return: boolean | null;
    price: number | null;
    sequence_number: number | null;
    refund_status: string | null;
    /** IQD paid back for items on this order's completed refunds (kept by the database). */
    refunded_amount: number | null;
}

/**
 * True when a completed order's *completion* falls within [periodStart, periodEnd] (inclusive days, UTC).
 *
 * Payroll buckets completed orders by `completed_at` — the date the order was MARKED completed —
 * not by `created_at` (when the order was placed). An order placed before a pay period but completed
 * inside it (e.g. the customer's money arrived late) belongs to the period in which it completed; the
 * employee is paid for it in that run. Bucketing by `created_at` would bury such an order in the
 * already-paid window it was placed in, so it would be paid by nobody. Orders with no `completed_at`
 * (historical imports that never transitioned through the trigger) are excluded.
 */
export function isCompletedInPeriod(
    completedAt: string | null,
    periodStart: string,
    periodEnd: string
): boolean {
    if (!completedAt) return false;
    return isInPeriod(completedAt, periodStart, periodEnd);
}

/**
 * Pay periods are Baghdad calendar days. Iraq is UTC+3 all year, so a period's first
 * instant is 21:00 UTC the day before; bucketing on UTC days would hand the first three
 * hours of every Baghdad day to the previous day (orders completed 00:00-03:00 would be
 * paid in the wrong run). Compare instants, not strings: offsets differ between sources.
 */
function periodBounds(periodStart: string, periodEnd: string): { from: number; to: number } {
    return {
        from: baghdadDayStart(periodStart),
        to: baghdadDayStart(addDaysToDayKey(periodEnd, 1)) - 1,
    };
}

function isInPeriod(timestamp: string, periodStart: string, periodEnd: string): boolean {
    const at = Date.parse(timestamp);
    if (Number.isNaN(at)) return false;
    const { from, to } = periodBounds(periodStart, periodEnd);
    return at >= from && at <= to;
}

/** A return/refund order row (any status) — for refund linkage + the returned-after-payment flag. */
interface ReturnOrderRow {
    id: string;
    created_at: string;
    order_id: string;
    customer_name: string | null;
    status: string;
    original_order_id: string | null;
}

/** Identifiers of completed orders that were later refunded (derived from return orders). */
interface RefundedOriginals {
    /** original_order_id values present on return orders. */
    ids: Set<string>;
    /** Original sequence numbers parsed from `RTN-{seq}-{n}` return codes. */
    seqs: Set<number>;
}

/**
 * Classify a completed order into a quality bucket.
 *
 * A completed order is treated as a refund when ANY of these hold:
 *  - it is itself a return order (`is_return`) or has a negative price;
 *  - it is the ORIGINAL of a refund — i.e. a return order links to it via
 *    `original_order_id`, or a `RTN-{thisSequence}-{n}` return code exists.
 *    (The original keeps `status='completed'`, so without this link a refunded
 *    delivery would be wrongly paid as genuine revenue.)
 */
function classifyOrder(o: PayOrderRow, refunded: RefundedOriginals): OrderBucket {
    // Partly refunded: still a sale, paid in proportion to what was kept
    // (keptShare). Checked before the link fallbacks, which would otherwise
    // see its refund order and drop it whole.
    if (o.refund_status === "partial") return "genuine";
    if (
        // Primary signal: the order's own refund dimension (pending or completed refund).
        o.refund_status === "refunded" ||
        o.refund_status === "pending" ||
        // Fallbacks (cover rows not yet carrying refund_status, or standalone returns):
        o.is_return ||
        (typeof o.price === "number" && o.price < 0) ||
        refunded.ids.has(o.id) ||
        (o.sequence_number != null && refunded.seqs.has(o.sequence_number))
    ) return "refund";
    // Replacement (re-ship, not a new sale). Fall back to the RPL- code in case the flag is unset.
    if (o.is_replacement || o.order_id?.startsWith("RPL-")) return "replacement";
    return "genuine";
}

/**
 * Share of a genuine order that still pays the per-order bonus: 1, or for a
 * partly refunded order the part of its price the customer kept (owner
 * decision 2026-10-27: commission on a partial refund is reduced in proportion).
 */
export function keptShare(o: Pick<PayOrderRow, "refund_status" | "refunded_amount" | "price">): number {
    if (o.refund_status !== "partial") return 1;
    const price = Number(o.price) || 0;
    if (price <= 0) return 0;
    return Math.min(1, Math.max(0, 1 - (Number(o.refunded_amount) || 0) / price));
}

const EMPTY_BREAKDOWN: OrderBreakdown = {
    completedTotal: 0, genuine: 0, replacements: 0, refunds: 0, qualityScore: 0,
};

const EMPTY_STATUS_BREAKDOWN: OrderStatusBreakdown = {
    total: 0, completed: 0, inTransit: 0, cancelled: 0, rejected: 0, noResponse: 0, pending: 0, returns: 0,
};

/** A lightweight order row (any status) — used for the whole-pipeline status breakdown. */
interface StatusOrderRow {
    id: string;
    created_at: string;
    status: string;
}

/** Tally a list of orders into a whole-pipeline status breakdown. */
function buildStatusBreakdown(rows: { status: string }[]): OrderStatusBreakdown {
    const b: OrderStatusBreakdown = { ...EMPTY_STATUS_BREAKDOWN, total: rows.length };
    for (const r of rows) {
        switch (r.status) {
            case "completed": b.completed++; break;
            case "in_transit":
            case "delivered": b.inTransit++; break;
            case "cancelled": b.cancelled++; break;
            case "rejected": b.rejected++; break;
            case "no_response": b.noResponse++; break;
            case "return_pending":
            case "refund_delivered":
            case "refund_failed": b.returns++; break;
            // new / contacted / confirmed / pending_checkout / suspended
            default: b.pending++; break;
        }
    }
    return b;
}

interface UserProfileRow {
    id: string;
    email: string;
    display_name: string | null;
    role: string;
    avatar_url: string | null;
    is_active: boolean;
    /** Baghdad day the member joined this store. Pay never starts before it (board P2). */
    joined_on: string;
}

interface ActivityLogRow {
    user_id: string;
    created_at: string;
}

/**
 * Fetch every row from a query, paging past Supabase's 1000-row default cap.
 * `build(from, to)` must return a query with the same filters plus a stable order.
 */
async function fetchAllRows<T>(
    build: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>
): Promise<T[]> {
    const PAGE = 1000;
    const all: T[] = [];
    let from = 0;
    // Cap total pages defensively (50k rows) to avoid runaway loops.
    for (let page = 0; page < 50; page++) {
        const { data, error } = await build(from, from + PAGE - 1);
        // A failed page must fail the load: a short list would underpay silently.
        if (error) throw new Error(error.message);
        if (!data || data.length === 0) break;
        all.push(...data);
        if (data.length < PAGE) break;
        from += PAGE;
    }
    return all;
}

/** Count working days (every day but Sunday) in an inclusive range of day keys. */
function countWorkingDays(startDate: string, endDate: string): number {
    let count = 0;
    const current = new Date(startDate + "T00:00:00Z");
    const end = new Date(endDate + "T23:59:59Z");
    while (current <= end) {
        if (current.getUTCDay() !== 0) count++;
        current.setUTCDate(current.getUTCDate() + 1);
    }
    return count;
}

/**
 * The base salary a pay period earns (money-rules board P1, 2026-11-15).
 * Each calendar month the period touches pays its share of the monthly salary:
 * monthly × working days of the period in that month ÷ working days in that month.
 * A whole month pays exactly one monthly salary, and two half-month periods add up to it.
 */
export function periodBaseSalary(monthly: number, periodStart: string, periodEnd: string): number {
    if (monthly <= 0 || periodEnd < periodStart) return 0;
    let total = 0;
    let cursor = periodStart;
    while (cursor <= periodEnd) {
        const [year, month] = cursor.split("-").map(Number);
        const monthFirst = `${cursor.slice(0, 7)}-01`;
        const monthLast = new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10);
        const segmentEnd = monthLast < periodEnd ? monthLast : periodEnd;
        total += (monthly * countWorkingDays(cursor, segmentEnd)) / countWorkingDays(monthFirst, monthLast);
        cursor = addDaysToDayKey(segmentEnd, 1);
    }
    return Math.round(total);
}

export type OrderAttributionMode = "all" | "last_touched";
export type PeriodMode = "since_last" | "custom";

/** Per-employee period override. If absent for an employee, the global period is used. */
export type EmployeePeriodOverrides = Map<string, { start: string; end: string }>;

interface SalaryConfigRow {
    employee_id: string;
    base_monthly_salary: number;
    per_order_bonus: number;
    use_role_defaults: boolean;
}

interface RoleDefaultRow {
    role: string;
    base_monthly_salary: number;
    per_order_bonus: number;
}

interface PaidRecordRow {
    id: string;
    employee_id: string;
    period_start: string;
    period_end: string;
    net_salary: number;
    amount_paid: number | null;
    paid_at: string;
}

/** Everything the payroll calculation reads for one store and one date window. */
interface PayrollSource {
    employees: UserProfileRow[];
    activityLogs: ActivityLogRow[];
    completedOrders: PayOrderRow[];
    /** Unpaid orders finished on days a payroll already covered (any date), by id in `facts.late`. */
    lateOrders: PayOrderRow[];
    inTransitOrders: PayOrderRow[];
    facts: PayrollOrderFacts;
    /** First instant of the loaded window. */
    windowStart: string;
    allOrders: StatusOrderRow[];
    returnOrders: ReturnOrderRow[];
    advances: SalaryAdvance[];
    penalties: SalaryPenalty[];
    bonuses: PerformanceBonus[];
    salaryConfigs: SalaryConfigRow[];
    roleDefaults: RoleDefaultRow[];
    /** Latest paid period_end per employee. */
    lastPayrollDates: Map<string, string>;
    /** Paid records overlapping the fetch window: the double-payment guard. */
    paidRecordsInWindow: PaidRecordRow[];
}

const EMPTY_SOURCE: PayrollSource = {
    employees: [], activityLogs: [], completedOrders: [], lateOrders: [], inTransitOrders: [], allOrders: [], returnOrders: [],
    facts: NO_PAYROLL_ORDER_FACTS, windowStart: "",
    advances: [], penalties: [], bonuses: [], salaryConfigs: [], roleDefaults: [],
    lastPayrollDates: new Map(), paidRecordsInWindow: [],
};

function must<T>(res: { data: T | null; error: { message: string } | null }): T {
    if (res.error) throw new Error(res.error.message);
    if (res.data === null) throw new Error("Payroll query returned no data");
    return res.data;
}

/** Orders that can earn a bonus: this store's, not trashed, not a test, not a gift or something staff took. */
const payOrders = (tenantId: string) =>
    supabase
        .from("orders")
        .select("id, created_at, completed_at, order_id, customer_name, status, is_replacement, is_return, price, sequence_number, refund_status, refunded_amount")
        .eq("tenant_id", tenantId)
        .is("deleted_at", null)
        .or("is_test.is.null,is_test.eq.false")
        .is("take_kind", null);

/** Runs `read` for each slice of `ids` (a long id list does not fit in one request) and joins the rows. */
async function readByIds<T>(ids: string[], read: (slice: string[]) => Promise<T[]>): Promise<T[]> {
    const SLICE = 100;
    const slices = Array.from({ length: Math.ceil(ids.length / SLICE) }, (_, i) => ids.slice(i * SLICE, (i + 1) * SLICE));
    return (await Promise.all(slices.map(read))).flat();
}

/**
 * Status changes for "By employee": every change since the window opened, plus the
 * whole history of the loaded orders that have none in it (still on the road, or
 * finished before the window). Oldest first.
 */
async function fetchStatusChanges(tenantId: string, source: PayrollSource): Promise<OrderStatusChange[]> {
    const changes = () =>
        supabase.from("order_status_history").select("order_id, from_status, changed_by").eq("tenant_id", tenantId);
    const recent = await fetchAllRows<OrderStatusChange>((from, to) =>
        changes().gte("changed_at", source.windowStart).order("changed_at", { ascending: true }).order("id", { ascending: true }).range(from, to)
    );
    const seen = new Set(recent.map((c) => c.order_id));
    const older = [...source.inTransitOrders, ...source.lateOrders].map((o) => o.id).filter((id) => !seen.has(id));
    const rest = await readByIds(older, (ids) =>
        fetchAllRows<OrderStatusChange>((from, to) =>
            changes().in("order_id", ids).order("changed_at", { ascending: true }).order("id", { ascending: true }).range(from, to)
        )
    );
    return [...rest, ...recent];
}

/**
 * Loads one store's payroll inputs. Every read is filtered by `tenantId`: RLS alone
 * would add every other store the viewer belongs to. Any failed read throws, so a
 * partial load can never show a smaller salary as if it were correct.
 */
export async function fetchPayrollSource(tenantId: string, fetchStart: string, fetchEnd: string, periodMode: PeriodMode): Promise<PayrollSource> {
    // ── Phase 1: roster, configs, deductions, and payroll history ──
    // We need the payroll history first to learn each employee's "since last"
    // start, which may predate the 90-day default fetch window.
    const [membersRes, configRes, roleRes, advRes, penRes, bonRes, payrollRes] = await Promise.all([
        // The roster is this store's active members; their role here sets the default rate.
        supabase.from("tenant_members").select("user_id, role, joined_at, invited_at").eq("tenant_id", tenantId).eq("status", "active"),
        supabase.from("employee_salary_configs")
            .select("employee_id, base_monthly_salary, per_order_bonus, use_role_defaults")
            .eq("tenant_id", tenantId),
        supabase.from("role_salary_defaults").select("role, base_monthly_salary, per_order_bonus").eq("tenant_id", tenantId),
        supabase.from("salary_advances").select("*").eq("tenant_id", tenantId).eq("is_deducted", false),
        supabase.from("salary_penalties").select("*").eq("tenant_id", tenantId).eq("is_applied", false),
        supabase.from("performance_bonuses").select("*").eq("tenant_id", tenantId).eq("is_applied", false),
        supabase
            .from("payroll_records")
            .select("employee_id, period_end")
            .eq("tenant_id", tenantId)
            .eq("status", "paid")
            .order("period_end", { ascending: false }),
    ]);

    const members = must(membersRes);
    const memberRole = new Map<string, string>(members.map((m) => [m.user_id, m.role]));
    // A member who accepted an invite has joined_at; older rows only have invited_at.
    const memberJoinedOn = new Map<string, string>();
    for (const m of members) {
        const day = toBaghdadDayKey(m.joined_at ?? m.invited_at);
        if (day) memberJoinedOn.set(m.user_id, day);
    }
    const profiles = memberRole.size === 0
        ? []
        : must(await supabase
            .from("user_profiles")
            .select("id, email, display_name, role, avatar_url, is_active")
            .in("id", [...memberRole.keys()])
            .eq("is_active", true));
    const employees: UserProfileRow[] = profiles.map((p) => ({
        ...p,
        role: memberRole.get(p.id) ?? p.role,
        joined_on: memberJoinedOn.get(p.id) ?? "",
    }));

    const lastPayrollDates = new Map<string, string>();
    for (const row of must(payrollRes)) {
        if (!lastPayrollDates.has(row.employee_id)) lastPayrollDates.set(row.employee_id, row.period_end);
    }

    // In "since last" mode, extend the window back to cover the earliest
    // per-employee period so order/activity counts aren't silently truncated.
    // This is what makes "Since Last Payroll" and an equivalent Custom range agree.
    let windowStart = fetchStart;
    if (periodMode === "since_last") {
        for (const periodEnd of lastPayrollDates.values()) {
            if (periodEnd < windowStart) windowStart = periodEnd;
        }
    }

    // ── Phase 2: time-windowed data (activity, orders, returns, overlap guard) ──
    // Orders and activity logs are paginated past Supabase's 1000-row cap —
    // without this, a wide window (e.g. "Since Last Payroll") silently truncates
    // the order set and undercounts every employee.
    const bounds = periodBounds(windowStart, fetchEnd);
    const wStart = new Date(bounds.from).toISOString();
    const wEnd = new Date(bounds.to).toISOString();
    const [facts, activityLogs, paidInWindowRes, completedOrders, returnOrders, inTransitOrders, allOrders] = await Promise.all([
        // What earlier payrolls already paid, per employee.
        fetchPayrollOrderFacts(tenantId, windowStart, fetchEnd),

        // Presence days. Wide window — we'll slice per-employee client-side
        fetchAllRows<ActivityLogRow>((from, to) =>
            supabase
                .from("activity_logs")
                .select("user_id, created_at")
                .eq("tenant_id", tenantId)
                .gte("created_at", wStart)
                .lte("created_at", wEnd)
                .order("created_at", { ascending: true })
                .range(from, to)
        ),

        // For duplicate guard: all paid records that overlap the fetch window
        supabase
            .from("payroll_records")
            .select("id, employee_id, period_start, period_end, net_salary, amount_paid, paid_at")
            .eq("tenant_id", tenantId)
            .eq("status", "paid")
            .lte("period_start", fetchEnd)
            .gte("period_end", windowStart),

        // Completed orders — filter by completed_at (when the order was MARKED completed),
        // NOT created_at. An order placed before the window but completed inside it (late-arriving
        // money) belongs to the period it completed in; created_at bucketing would lose it.
        // Pull the flags + sequence so we can split genuine deliveries from replacements/refunds.
        fetchAllRows<PayOrderRow>((from, to) =>
            payOrders(tenantId)
                .eq("status", "completed")
                .gte("completed_at", wStart)
                .lte("completed_at", wEnd)
                .order("completed_at", { ascending: true })
                .range(from, to)
        ),

        // ALL return/refund orders (any status, any date) — used to detect which
        // completed originals were refunded, and for the returned-after-payment flag.
        // A refund can be created long after the original delivery, so we don't
        // window this; the set is small.
        fetchAllRows<ReturnOrderRow>((from, to) =>
            supabase
                .from("orders")
                .select("id, created_at, order_id, customer_name, status, original_order_id")
                .eq("tenant_id", tenantId)
                .eq("is_return", true)
                .is("deleted_at", null)
                .order("created_at", { ascending: true })
                .range(from, to)
        ),

        // Orders out with the courier right now (any date): the "if they all arrive"
        // projection only, by the same rules as pay. Pay itself counts completed orders.
        fetchAllRows<PayOrderRow>((from, to) =>
            payOrders(tenantId)
                .in("status", [...IN_TRANSIT_STATUSES])
                .order("id", { ascending: true })
                .range(from, to)
        ),

        // ALL orders (any status) created in the window — lightweight (id/date/status only).
        // Drives the whole-pipeline status breakdown shown on the payslip (came in,
        // cancelled, no-response, rejected, in-transit, …), not just completed deliveries.
        fetchAllRows<StatusOrderRow>((from, to) =>
            supabase
                .from("orders")
                .select("id, created_at, status")
                .eq("tenant_id", tenantId)
                .gte("created_at", wStart)
                .lte("created_at", wEnd)
                .order("created_at", { ascending: true })
                .range(from, to)
        ),
    ]);

    const lateIds = [...new Set([...facts.late.values()].flatMap((ids) => [...ids]))];
    const lateOrders = await readByIds(lateIds, async (ids) =>
        must(await payOrders(tenantId).eq("status", "completed").in("id", ids)) as PayOrderRow[]
    );

    return {
        employees,
        activityLogs,
        completedOrders,
        lateOrders,
        inTransitOrders,
        facts,
        windowStart: wStart,
        allOrders,
        returnOrders,
        advances: must(advRes),
        penalties: must(penRes),
        bonuses: must(bonRes),
        salaryConfigs: must(configRes),
        roleDefaults: must(roleRes),
        lastPayrollDates,
        paidRecordsInWindow: must(paidInWindowRes),
    };
}

export function useSalaries(
    globalPeriodStart: string,
    globalPeriodEnd: string,
    attributionMode: OrderAttributionMode = "all",
    periodOverrides: EmployeePeriodOverrides = new Map(),
    periodMode: PeriodMode = "custom"
) {
    const { tenantId } = useAuth();

    // Compute the widest date window across global + all overrides so one fetch covers everything
    const { fetchStart, fetchEnd } = useMemo(() => {
        let start = globalPeriodStart;
        let end = globalPeriodEnd;
        for (const ov of periodOverrides.values()) {
            if (ov.start < start) start = ov.start;
            if (ov.end > end) end = ov.end;
        }
        return { fetchStart: start, fetchEnd: end };
    }, [globalPeriodStart, globalPeriodEnd, periodOverrides]);

    const query = useQuery<PayrollSource>({
        queryKey: payrollKeys.period(tenantId, fetchStart, fetchEnd, periodMode),
        enabled: !!tenantId && !!fetchStart && !!fetchEnd,
        placeholderData: keepPreviousData,
        queryFn: () => (tenantId ? fetchPayrollSource(tenantId, fetchStart, fetchEnd, periodMode) : Promise.resolve(EMPTY_SOURCE)),
    });

    const source = query.data;
    const creditQuery = useQuery<OrderStatusChange[]>({
        queryKey: payrollKeys.credit(tenantId, query.dataUpdatedAt),
        enabled: attributionMode === "last_touched" && !!tenantId && !!source,
        placeholderData: keepPreviousData,
        queryFn: () => (tenantId && source ? fetchStatusChanges(tenantId, source) : Promise.resolve([])),
    });
    const statusChanges = creditQuery.data;

    const {
        employees, activityLogs, completedOrders, lateOrders, inTransitOrders, facts, allOrders, returnOrders,
        advances, penalties, bonuses, salaryConfigs, roleDefaults, lastPayrollDates, paidRecordsInWindow,
    } = source ?? EMPTY_SOURCE;

    const getEffectiveRate = useCallback(
        (employeeId: string, role: string): EffectiveSalaryRate => {
            const empConfig = salaryConfigs.find(c => c.employee_id === employeeId);
            if (empConfig && !empConfig.use_role_defaults) {
                return {
                    baseMonthlySalary: empConfig.base_monthly_salary,
                    perOrderBonus: empConfig.per_order_bonus,
                    source: "employee_config",
                };
            }
            const roleDef = roleDefaults.find(r => r.role === role);
            if (roleDef) {
                return {
                    baseMonthlySalary: roleDef.base_monthly_salary,
                    perOrderBonus: roleDef.per_order_bonus,
                    source: "role_default",
                };
            }
            return { baseMonthlySalary: 0, perOrderBonus: 0, source: "none" };
        },
        [salaryConfigs, roleDefaults]
    );

    // Set of completed originals that were later refunded, derived from return orders.
    // Link by original_order_id (when set) and by the `RTN-{originalSequence}-{n}` code.
    const refundedOriginals = useMemo((): RefundedOriginals => {
        const ids = new Set<string>();
        const seqs = new Set<number>();
        for (const r of returnOrders) {
            // A failed, rejected or cancelled refund means the money was NOT returned,
            // so the original stays genuine revenue — don't exclude it.
            if (r.status === "refund_failed" || r.status === "rejected" || r.status === "cancelled") continue;
            if (r.original_order_id) ids.add(r.original_order_id);
            if (r.order_id?.startsWith("RTN-")) {
                const seq = Number.parseInt(r.order_id.split("-")[1], 10);
                if (!Number.isNaN(seq)) seqs.add(seq);
            }
        }
        return { ids, seqs };
    }, [returnOrders]);

    const employeePayrollData = useMemo((): EmployeePayrollData[] => {
        if (!globalPeriodStart || !globalPeriodEnd) return [];

        const orderLastTouchedBy = lastTouchedBy(statusChanges ?? [], employees);

        return employees.map(emp => {
            // Resolve this employee's effective period
            const manualOverride = periodOverrides.get(emp.id);
            let periodStart: string;
            let periodEnd: string;

            if (manualOverride) {
                periodStart = manualOverride.start;
                periodEnd = manualOverride.end;
            } else if (periodMode === "since_last") {
                const lastPaid = lastPayrollDates.get(emp.id);
                if (lastPaid) {
                    // Day after last payroll
                    periodStart = addDaysToDayKey(lastPaid, 1);
                } else {
                    periodStart = globalPeriodStart; // No history: the page's look-back, clamped to the join day below
                }
                periodEnd = globalPeriodEnd;
            } else {
                periodStart = globalPeriodStart;
                periodEnd = globalPeriodEnd;
            }
            // Pay starts on the join day at the earliest: no base, and no "absence",
            // for days before the member joined (board P2).
            if (emp.joined_on > periodStart) periodStart = emp.joined_on;

            const workingDaysInPeriod = countWorkingDays(periodStart, periodEnd);
            const effectiveRate = getEffectiveRate(emp.id, emp.role);
            const baseSalary = periodBaseSalary(effectiveRate.baseMonthlySalary, periodStart, periodEnd);

            // Filter logs to this employee's period
            const empLogs = activityLogs.filter(l =>
                l.user_id === emp.id && isInPeriod(l.created_at, periodStart, periodEnd)
            );

            const overlap = paidRecordsInWindow.find(
                r => r.employee_id === emp.id && r.period_start <= periodEnd && r.period_end >= periodStart
            );
            const overlappingPayroll = overlap
                ? { ...overlap, fullyCovered: overlap.period_start <= periodStart && overlap.period_end >= periodEnd }
                : null;

            // An order pays a person once. A period paid in full keeps showing the orders it had.
            const settled = overlappingPayroll?.fullyCovered ? undefined : facts.settled.get(emp.id);
            // "Since last payroll" also takes along what was finished on paid days after that payroll ran.
            const lateIds = !manualOverride && periodMode === "since_last" ? facts.late.get(emp.id) : undefined;
            const late = lateIds
                ? lateOrders.filter(o => lateIds.has(o.id) && classifyOrder(o, refundedOriginals) === "genuine")
                : [];
            const takenAlong = new Set(late.map(o => o.id));

            // Bucket by completion date, not order date — see isCompletedInPeriod.
            const periodCompletedOrders = [
                ...late,
                ...completedOrders.filter(o =>
                    isCompletedInPeriod(o.completed_at, periodStart, periodEnd) && !settled?.has(o.id) && !takenAlong.has(o.id)
                ),
            ];

            // Attribution: all completed orders in period OR only those last-touched by this employee
            const attributedOrders = attributionMode === "all"
                ? periodCompletedOrders
                : periodCompletedOrders.filter(o => orderLastTouchedBy.get(o.id) === emp.id);

            // Whole-pipeline status breakdown of every order CREATED in the period
            // (same attribution rule as completed orders, so the two stay consistent).
            const periodAllOrders = allOrders.filter(o => isInPeriod(o.created_at, periodStart, periodEnd));
            const attributedAllOrders = attributionMode === "all"
                ? periodAllOrders
                : periodAllOrders.filter(o => orderLastTouchedBy.get(o.id) === emp.id);
            const orderStatusBreakdown = buildStatusBreakdown(attributedAllOrders);

            // Classify each completed order into a quality bucket. Only genuine orders pay.
            const bucketRank: Record<OrderBucket, number> = { refund: 0, replacement: 1, genuine: 2 };
            const orderDetails: CountedOrderDetail[] = attributedOrders
                .map(o => ({
                    id: o.id,
                    orderId: o.order_id,
                    customerName: o.customer_name ?? "—",
                    status: o.status,
                    bucket: classifyOrder(o, refundedOriginals),
                    createdAt: o.created_at,
                    completedAt: o.completed_at,
                    // Net of any partial refund, so the drill-down shows what the sale is worth.
                    // A swap may add to what was paid, so what came back can pass the first price.
                    amount: Math.max(0, (o.price ?? 0) - (o.refund_status === "partial" ? (o.refunded_amount ?? 0) : 0)),
                    share: keptShare(o),
                }))
                // Flagged orders (refunds, then replacements) first so they stay visible if the list is
                // capped; then most-recently-completed first (the date that placed it in this period).
                .sort((a, b) =>
                    bucketRank[a.bucket] - bucketRank[b.bucket] ||
                    (b.completedAt ?? b.createdAt).localeCompare(a.completedAt ?? a.createdAt)
                );

            let genuine = 0, replacements = 0, refunds = 0;
            for (const d of orderDetails) {
                if (d.bucket === "genuine") genuine++;
                else if (d.bucket === "replacement") replacements++;
                else refunds++;
            }
            const completedTotal = orderDetails.length;
            const orderBreakdown: OrderBreakdown = {
                completedTotal,
                genuine,
                replacements,
                refunds,
                qualityScore: completedTotal > 0 ? genuine / completedTotal : 0,
            };
            // Only genuine deliveries earn the per-order bonus; a partly refunded
            // one earns the share the customer kept.
            const completedOrdersCount = genuine;
            const orderIds = orderDetails.filter(d => d.bucket === "genuine").map(d => d.id);
            const payableUnits = orderDetails.reduce((sum, d) => sum + (d.bucket === "genuine" ? d.share : 0), 0);

            // Advisory: returned after the payroll that paid this person for the order.
            const returnedIds = facts.returned.get(emp.id);
            const returnedAfterPayment: ReturnedAfterPayment[] = returnOrders
                .filter(r => returnedIds?.has(r.id))
                .map(r => ({
                    id: r.id,
                    orderId: r.order_id,
                    customerName: r.customer_name ?? "—",
                    createdAt: r.created_at,
                    status: r.status,
                }));

            // Attendance: days with any activity log, a clock-in or a till sale. Cashiers switch
            // in by PIN on a shared login, so the till is the only trace of their day.
            const activeDays = new Set([
                ...empLogs.map(l => toBaghdadDayKey(l.created_at)),
                ...[...(facts.tillDays.get(emp.id) ?? [])].filter(day => day >= periodStart && day <= periodEnd),
            ]);
            const absenceDays = Math.max(0, workingDaysInPeriod - activeDays.size);
            // A day off costs that day's share of this period's base, so absence never exceeds the base.
            const dailyRate = workingDaysInPeriod > 0 ? baseSalary / workingDaysInPeriod : 0;
            const absenceDeduction = Math.round(absenceDays * dailyRate);

            const pendingAdvances = advances.filter(a => a.employee_id === emp.id);
            const pendingPenalties = penalties.filter(p => p.employee_id === emp.id);
            const memberBonuses = bonuses.filter(b => b.employee_id === emp.id);
            const pendingBonuses = memberBonuses.filter(b => !b.carried_from_payroll_id);
            const carriedIn = memberBonuses.filter(b => b.carried_from_payroll_id).reduce((s, b) => s + b.amount, 0);

            const advancesTotal = pendingAdvances.reduce((s, a) => s + a.amount, 0);
            const penaltiesTotal = pendingPenalties.reduce((s, p) => s + p.amount, 0);
            const performanceBonusesTotal = pendingBonuses.reduce((s, b) => s + b.amount, 0);
            const orderBonus = Math.round(payableUnits * effectiveRate.perOrderBonus);

            const grossSalary = baseSalary + orderBonus + performanceBonusesTotal;
            const netSalary = Math.max(0, grossSalary + carriedIn - absenceDeduction - advancesTotal - penaltiesTotal);
            const arriving = inTransitOrders.filter(o =>
                (attributionMode === "all" || orderLastTouchedBy.get(o.id) === emp.id) &&
                classifyOrder(o, refundedOriginals) === "genuine" && !facts.settled.get(emp.id)?.has(o.id)
            );
            const inTransit = projectInTransit(
                { grossSalary, carriedIn, absenceDeduction, advancesTotal, penaltiesTotal },
                arriving.length,
                effectiveRate.perOrderBonus,
                arriving.reduce((sum, o) => sum + keptShare(o), 0),
            );

            const calculation: PayrollCalculation = {
                employeeId: emp.id,
                periodStart,
                periodEnd,
                baseSalary,
                completedOrdersCount,
                orderIds,
                ordersCounted: attributionMode,
                lateOrders: orderIds.filter(id => takenAlong.has(id)).length,
                orderBreakdown,
                orderStatusBreakdown,
                orderBonus,
                pendingBonuses,
                performanceBonusesTotal,
                carriedIn,
                pendingAdvances,
                advancesTotal,
                pendingPenalties,
                penaltiesTotal,
                absenceDays,
                absenceDeduction,
                grossSalary,
                netSalary,
                inTransit,
            };

            return {
                employee: {
                    id: emp.id,
                    displayName: emp.display_name,
                    email: emp.email,
                    role: emp.role,
                    avatarUrl: emp.avatar_url,
                    isActive: emp.is_active,
                },
                effectiveRate,
                calculation,
                lastPayrollDate: lastPayrollDates.get(emp.id) ?? null,
                overlappingPayroll,
                orderDetails,
                returnedAfterPayment,
                inTransitOrderIds: arriving.map(o => o.id),
            };
        });
    }, [
        employees, activityLogs, completedOrders, lateOrders, inTransitOrders, facts, statusChanges, allOrders, returnOrders,
        refundedOriginals, attributionMode,
        advances, penalties, bonuses, getEffectiveRate,
        globalPeriodStart, globalPeriodEnd, periodOverrides, lastPayrollDates,
        paidRecordsInWindow, periodMode,
    ]);

    // Business-wide breakdown over the global period (distinct orders — avoids
    // double-counting the same completed orders across employees in "all" mode).
    const periodBreakdown = useMemo((): OrderBreakdown => {
        if (!globalPeriodStart || !globalPeriodEnd) return EMPTY_BREAKDOWN;
        const inPeriod = completedOrders.filter(o =>
            isCompletedInPeriod(o.completed_at, globalPeriodStart, globalPeriodEnd)
        );
        let genuine = 0, replacements = 0, refunds = 0;
        for (const o of inPeriod) {
            const bucket = classifyOrder(o, refundedOriginals);
            if (bucket === "genuine") genuine++;
            else if (bucket === "replacement") replacements++;
            else refunds++;
        }
        const completedTotal = inPeriod.length;
        return {
            completedTotal,
            genuine,
            replacements,
            refunds,
            qualityScore: completedTotal > 0 ? genuine / completedTotal : 0,
        };
    }, [completedOrders, refundedOriginals, globalPeriodStart, globalPeriodEnd]);

    const totalPendingAdvances = useMemo(
        () => advances.reduce((s, a) => s + a.amount, 0),
        [advances]
    );
    const totalPendingPenalties = useMemo(
        () => penalties.reduce((s, p) => s + p.amount, 0),
        [penalties]
    );

    return {
        employeePayrollData,
        isLoading: query.isPending || (attributionMode === "last_touched" && creditQuery.isPending),
        totalPendingAdvances,
        totalPendingPenalties,
        periodBreakdown,
        lastPayrollDates,
        failed: query.isError || (attributionMode === "last_touched" && creditQuery.isError),
        refresh: query.refetch,
    };
}
