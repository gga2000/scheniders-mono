"use client";

import { baghdadHour, baghdadDayOfWeek } from "@/lib/analytics/dashboard-calculations";
import type { ReportOrder } from "@/lib/analytics/report-order-facts";
import { deliveryRatePct } from "@/lib/analytics/delivery-rate";
import { ORDER_CHIP_PREDICATES } from "@/lib/orders/order-chips";

// ============================================
// TYPE DEFINITIONS
// ============================================

export interface StatusFlowMetrics {
    status: string;
    label: string;
    count: number;
    percentage: number;
    conversionRate: number; // Rate to next status
    avgTimeInStatus: number; // Hours
    color: string;
}

export interface KPIMetrics {
    totalOrders: number;
    totalOrdersChange: number;
    /** delivered ÷ (delivered + rejected); null while no order has an answer at the door. */
    deliveryRate: number | null;
    /** The rate's base, shown on the card: delivered, out of the orders that got an answer at the door. */
    deliveredCount: number;
    decidedCount: number;
    /** Percentage points (rates), not relative percent. */
    deliveryRateChange: number;
    /** Confirmed ÷ contacted; null while no order was contacted. */
    contactSuccessRate: number | null;
    contactSuccessChange: number;
    /** Rejected ÷ (delivered + rejected); null while no order has an answer at the door. */
    rejectionRate: number | null;
    rejectionRateChange: number;
    /** No answer ÷ contacted; null while no order was contacted. */
    noResponseRate: number | null;
    noResponseChange: number;
    /** Hours from order to delivery; null while no order was delivered. */
    avgProcessingTime: number | null;
    avgProcessingTimeChange: number;
}

export interface ContactAttemptMetrics {
    attempts: number;
    label: string;
    count: number;
    confirmationRate: number;
    color: string;
}

export interface CityPerformanceMetrics {
    city: string;
    totalOrders: number;
    delivered: number;
    rejected: number;
    /** delivered ÷ (delivered + rejected); null while none of the city's orders has an answer (round 15: 0 of 0 drew a red 0%). */
    deliveryRate: number | null;
    avgDeliveryDays: number;
    noResponse: number;
    trend: 'up' | 'down' | 'stable';
}

export interface RejectionReasonMetrics {
    reason: string;
    count: number;
    percentage: number;
    topCity?: string;
}

export interface TimeAnalysisMetrics {
    hourlyDistribution: { hour: number; count: number }[];
    dailyDistribution: { day: string; count: number; dayIndex: number }[];
    processingTimeDistribution: { bucket: string; count: number }[];
}

export interface AttentionFlagMetrics {
    flagType: string;
    label: string;
    count: number;
    severity: 'low' | 'medium' | 'high';
}

// ============================================
// STATUS FLOW CALCULATIONS
// ============================================

const STATUS_CONFIG: Record<string, { label: string; color: string; order: number }> = {
    new: { label: "New", color: "#3B82F6", order: 0 },
    contacted: { label: "Contacted", color: "#8B5CF6", order: 1 },
    confirmed: { label: "Confirmed", color: "#10B981", order: 2 },
    cancelled: { label: "Cancelled", color: "#6B7280", order: 2 },
    no_response: { label: "No Response", color: "#F59E0B", order: 2 },
    in_transit: { label: "In Transit", color: "#06B6D4", order: 3 },
    delivered: { label: "Delivered", color: "#22C55E", order: 4 },
    rejected: { label: "Rejected", color: "#EF4444", order: 4 },
    completed: { label: "Completed", color: "#14B8A6", order: 5 },
    refund_or_replacement: { label: "Refunded or replaced", color: "#F97316", order: 6 },
    pending_checkout: { label: "Pending Checkout", color: "#A855F7", order: -1 },
};

/**
 * The row a sales order counts under, by the Orders chips' rules
 * (lib/orders/order-chips.ts), so «مكتمل» here is the «مكتمل» of Orders and the
 * dashboard: refunded, refund-pending and replacement orders have their own row,
 * and a return awaiting pickup is confirmed work, as on the «مؤكد» chip. Reports
 * used to count raw statuses: «مكتمل 189» beside the dashboard's 180 for the same
 * 30 days.
 */
function flowStatus(o: ReportOrder): string {
    if (o.status === "completed" && !ORDER_CHIP_PREDICATES.completed(o)) return "refund_or_replacement";
    if (ORDER_CHIP_PREDICATES.confirmed(o)) return "confirmed";
    return o.status;
}

export function calculateStatusFlow(orders: ReportOrder[]): StatusFlowMetrics[] {
    const statusCounts: Record<string, number> = {};
    const total = orders.length;

    orders.forEach(order => {
        const status = flowStatus(order);
        statusCounts[status] = (statusCounts[status] || 0) + 1;
    });

    return Object.entries(STATUS_CONFIG)
        .filter(([status]) => statusCounts[status] && statusCounts[status] > 0)
        .sort((a, b) => a[1].order - b[1].order)
        .map(([status, config]) => {
            const count = statusCounts[status] || 0;
            return {
                status,
                label: config.label,
                count,
                percentage: total > 0 ? (count / total) * 100 : 0,
                conversionRate: 0, // Will be calculated based on flow
                avgTimeInStatus: 0, // Would need status history for accurate calculation
                color: config.color,
            };
        });
}

// ============================================
// ORDER FUNNEL («وين راحت طلباتك»)
// ============================================

/**
 * Where the period's sales orders went, step by step: arrived, got past the
 * call, left with the courier, reached the customer. Every order sits in
 * exactly one bucket, so the leaks at each step add back up to `arrived`.
 * `delivered` uses the KPI rule (delivered or completed), so the funnel and
 * the top band never show two delivered counts.
 */
export interface OrderFunnel {
    arrived: number;
    /** Not called yet, or called with no answer recorded (new, contacted). */
    waiting: number;
    noResponse: number;
    cancelled: number;
    /** Set aside by the shop («متروكة»). */
    suspended: number;
    /** Got past the call: shipped, plus confirmed orders not handed to the courier yet. */
    confirmed: number;
    confirmedNotShipped: number;
    /** Left with the courier: on the road, delivered, refused at the door, or delivered and coming back. */
    shipped: number;
    inTransit: number;
    rejected: number;
    /** Delivered, then sent back (return pending or refund delivered). */
    returnedAfterDelivery: number;
    delivered: number;
}

export function calculateOrderFunnel(orders: ReportOrder[]): OrderFunnel {
    const f: OrderFunnel = {
        arrived: orders.length, waiting: 0, noResponse: 0, cancelled: 0, suspended: 0,
        confirmed: 0, confirmedNotShipped: 0, shipped: 0, inTransit: 0, rejected: 0,
        returnedAfterDelivery: 0, delivered: 0,
    };
    for (const o of orders) {
        switch (o.status) {
            case "no_response": f.noResponse++; break;
            case "cancelled": f.cancelled++; break;
            case "suspended": f.suspended++; break;
            case "confirmed": f.confirmedNotShipped++; break;
            case "in_transit": f.inTransit++; break;
            case "rejected": f.rejected++; break;
            case "delivered":
            case "completed": f.delivered++; break;
            case "return_pending":
            case "refund_delivered": f.returnedAfterDelivery++; break;
            // new, contacted, and any status the page does not know yet: not past the call.
            default: f.waiting++;
        }
    }
    f.shipped = f.inTransit + f.rejected + f.delivered + f.returnedAfterDelivery;
    f.confirmed = f.shipped + f.confirmedNotShipped;
    return f;
}

// ============================================
// KPI CALCULATIONS
// ============================================

export function calculateKPIs(currentOrders: ReportOrder[], previousOrders: ReportOrder[] = []): KPIMetrics {
    const calcMetrics = (orders: ReportOrder[]) => {
        const total = orders.length;
        const delivered = orders.filter(o => o.status === 'delivered' || o.status === 'completed').length;
        const rejected = orders.filter(o => o.status === 'rejected').length;
        const contacted = orders.filter(o => o.status !== 'new' && o.status !== 'pending_checkout').length;
        const confirmed = orders.filter(o =>
            ['confirmed', 'in_transit', 'delivered', 'completed'].includes(o.status)
        ).length;
        const noResponse = orders.filter(o => o.status === 'no_response').length;

        const shipped = delivered + rejected;
        const deliveryRate = deliveryRatePct(delivered, rejected);
        // No base, no rate: a week where nothing finished is «—», not a 0% that trends (round 19).
        const contactSuccessRate = contacted > 0 ? (confirmed / contacted) * 100 : null;
        const rejectionRate = shipped > 0 ? (rejected / shipped) * 100 : null;
        const noResponseRate = contacted > 0 ? (noResponse / contacted) * 100 : null;

        // Calculate avg processing time for delivered orders
        let avgProcessingTime: number | null = null;
        const deliveredOrders = orders.filter(o => o.delivered_at);
        if (deliveredOrders.length > 0) {
            const totalHours = deliveredOrders.reduce((sum, o) => {
                const created = new Date(o.created_at);
                const delivered = new Date(o.delivered_at!);
                return sum + (delivered.getTime() - created.getTime()) / (1000 * 60 * 60);
            }, 0);
            avgProcessingTime = totalHours / deliveredOrders.length;
        }

        return { total, delivered, shipped, deliveryRate, contactSuccessRate, rejectionRate, noResponseRate, avgProcessingTime };
    };

    const current = calcMetrics(currentOrders);
    const previous = calcMetrics(previousOrders);

    // Relative change for counts and times; 0 (no trend shown) when there is no baseline —
    // "+100%" against an empty previous period is not a trend.
    const calcChange = (curr: number, prev: number) => {
        if (prev === 0) return 0;
        return ((curr - prev) / prev) * 100;
    };
    // Rates change in percentage POINTS: 80% -> 79% is -1pp, not -1.2%. Needs a baseline,
    // and a rate on both sides: no answer yet is not a fall to 0%.
    const calcRateChange = (curr: number | null, prev: number | null, hasBaseline: boolean) =>
        hasBaseline && curr !== null && prev !== null ? curr - prev : 0;
    const hasBaseline = previousOrders.length > 0;

    return {
        totalOrders: current.total,
        totalOrdersChange: calcChange(current.total, previous.total),
        deliveryRate: current.deliveryRate,
        deliveredCount: current.delivered,
        decidedCount: current.shipped,
        deliveryRateChange: calcRateChange(current.deliveryRate, previous.deliveryRate, hasBaseline),
        contactSuccessRate: current.contactSuccessRate,
        contactSuccessChange: calcRateChange(current.contactSuccessRate, previous.contactSuccessRate, hasBaseline),
        rejectionRate: current.rejectionRate,
        rejectionRateChange: calcRateChange(current.rejectionRate, previous.rejectionRate, hasBaseline),
        noResponseRate: current.noResponseRate,
        noResponseChange: calcRateChange(current.noResponseRate, previous.noResponseRate, hasBaseline),
        avgProcessingTime: current.avgProcessingTime,
        avgProcessingTimeChange: current.avgProcessingTime !== null && previous.avgProcessingTime !== null
            ? calcChange(current.avgProcessingTime, previous.avgProcessingTime)
            : 0,
    };
}

// ============================================
// CONTACT ATTEMPT ANALYSIS
// ============================================

export function calculateContactAttempts(orders: ReportOrder[]): ContactAttemptMetrics[] {
    const buckets: Record<number, { count: number; confirmed: number }> = {
        0: { count: 0, confirmed: 0 },
        1: { count: 0, confirmed: 0 },
        2: { count: 0, confirmed: 0 },
        3: { count: 0, confirmed: 0 }, // 3+ attempts
    };

    orders.forEach(order => {
        const attempts = Math.min(order.contact_count || 0, 3);
        buckets[attempts].count++;
        if (['confirmed', 'in_transit', 'delivered', 'completed'].includes(order.status)) {
            buckets[attempts].confirmed++;
        }
    });

    const labels = ["0 (New)", "1 Attempt", "2 Attempts", "3+ Attempts"];
    const colors = ["#22C55E", "#EAB308", "#F97316", "#EF4444"];

    return Object.entries(buckets).map(([attempts, data], index) => ({
        attempts: parseInt(attempts),
        label: labels[index],
        count: data.count,
        confirmationRate: data.count > 0 ? (data.confirmed / data.count) * 100 : 0,
        color: colors[index],
    }));
}

// ============================================
// CITY PERFORMANCE ANALYSIS
// ============================================

export function calculateCityPerformance(orders: ReportOrder[]): CityPerformanceMetrics[] {
    const cityData: Record<string, {
        total: number;
        delivered: number;
        rejected: number;
        noResponse: number;
        totalDeliveryDays: number;
        deliveredCount: number;
    }> = {};

    orders.forEach(order => {
        const city = order.city || order.governorate_code || "Unknown";

        if (!cityData[city]) {
            cityData[city] = {
                total: 0,
                delivered: 0,
                rejected: 0,
                noResponse: 0,
                totalDeliveryDays: 0,
                deliveredCount: 0,
            };
        }

        cityData[city].total++;

        if (order.status === 'delivered' || order.status === 'completed') {
            cityData[city].delivered++;
            if (order.delivered_at) {
                const created = new Date(order.created_at);
                const delivered = new Date(order.delivered_at);
                const days = (delivered.getTime() - created.getTime()) / (1000 * 60 * 60 * 24);
                cityData[city].totalDeliveryDays += days;
                cityData[city].deliveredCount++;
            }
        } else if (order.status === 'rejected') {
            cityData[city].rejected++;
        } else if (order.status === 'no_response') {
            cityData[city].noResponse++;
        }
    });

    return Object.entries(cityData)
        .map(([city, data]) => {
            return {
                city,
                totalOrders: data.total,
                delivered: data.delivered,
                rejected: data.rejected,
                deliveryRate: deliveryRatePct(data.delivered, data.rejected),
                avgDeliveryDays: data.deliveredCount > 0 ? data.totalDeliveryDays / data.deliveredCount : 0,
                noResponse: data.noResponse,
                trend: 'stable' as const, // Would need historical data for actual trend
            };
        })
        .sort((a, b) => b.totalOrders - a.totalOrders);
}

// ============================================
// REJECTION REASON ANALYSIS
// ============================================

export function calculateRejectionReasons(orders: ReportOrder[]): RejectionReasonMetrics[] {
    const rejectedOrders = orders.filter(o => o.status === 'rejected');
    const reasonCounts: Record<string, { count: number; cities: Record<string, number> }> = {};

    rejectedOrders.forEach(order => {
        const reason = order.rejection_reason || "Unknown";
        const city = order.city || "Unknown";

        if (!reasonCounts[reason]) {
            reasonCounts[reason] = { count: 0, cities: {} };
        }
        reasonCounts[reason].count++;
        reasonCounts[reason].cities[city] = (reasonCounts[reason].cities[city] || 0) + 1;
    });

    const total = rejectedOrders.length;

    return Object.entries(reasonCounts)
        .map(([reason, data]) => {
            const topCity = Object.entries(data.cities)
                .sort((a, b) => b[1] - a[1])[0]?.[0];
            return {
                reason,
                count: data.count,
                percentage: total > 0 ? (data.count / total) * 100 : 0,
                topCity,
            };
        })
        .sort((a, b) => b.count - a.count);
}

// ============================================
// TIME-BASED ANALYSIS
// ============================================

export function calculateTimeAnalysis(orders: ReportOrder[]): TimeAnalysisMetrics {
    // Hourly distribution
    const hourlyData: Record<number, number> = {};
    for (let i = 0; i < 24; i++) hourlyData[i] = 0;

    // Daily distribution
    const dailyData: Record<number, number> = {};
    for (let i = 0; i < 7; i++) dailyData[i] = 0;
    const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

    // Processing time buckets (in hours)
    const processingBuckets: Record<string, number> = {
        "< 24h": 0,
        "1-2 days": 0,
        "2-3 days": 0,
        "3-5 days": 0,
        "5-7 days": 0,
        "7+ days": 0,
    };

    orders.forEach(order => {
        const createdDate = new Date(order.created_at);
        // Baghdad clock, like the dashboard and the server: the viewer's device zone must not move an order
        // into another hour or day.
        hourlyData[baghdadHour(createdDate)]++;
        dailyData[baghdadDayOfWeek(createdDate)]++;

        // Processing time for delivered orders
        if (order.delivered_at) {
            const delivered = new Date(order.delivered_at);
            const hours = (delivered.getTime() - createdDate.getTime()) / (1000 * 60 * 60);

            if (hours < 24) processingBuckets["< 24h"]++;
            else if (hours < 48) processingBuckets["1-2 days"]++;
            else if (hours < 72) processingBuckets["2-3 days"]++;
            else if (hours < 120) processingBuckets["3-5 days"]++;
            else if (hours < 168) processingBuckets["5-7 days"]++;
            else processingBuckets["7+ days"]++;
        }
    });

    return {
        hourlyDistribution: Object.entries(hourlyData).map(([hour, count]) => ({
            hour: parseInt(hour),
            count,
        })),
        dailyDistribution: Object.entries(dailyData).map(([dayIndex, count]) => ({
            day: dayNames[parseInt(dayIndex)],
            count,
            dayIndex: parseInt(dayIndex),
        })),
        processingTimeDistribution: Object.entries(processingBuckets).map(([bucket, count]) => ({
            bucket,
            count,
        })),
    };
}

// ============================================
// ATTENTION FLAGS ANALYSIS
// ============================================

export function calculateAttentionFlags(orders: ReportOrder[]): AttentionFlagMetrics[] {
    let missingPhone = 0;
    let missingProduct = 0;
    let invalidAddress = 0;
    let priceIssues = 0;

    orders.forEach(order => {
        if (!order.phone || order.phone.trim() === '') missingPhone++;
        // `attention_reasons` is the real signal. `orders.address_status` is never written (every order
        // keeps the column default), so counting it flagged every order as needing review.
        const reasons = order.attention_reasons || [];
        if (reasons.includes('missing_product')) missingProduct++;
        if (reasons.includes('price_changed')) priceIssues++;
        if (reasons.includes('address_issue')) invalidAddress++;
    });

    return [
        { flagType: 'missing_phone', label: 'Missing Phone', count: missingPhone, severity: 'high' as const },
        { flagType: 'missing_product', label: 'Missing Product', count: missingProduct, severity: 'high' as const },
        { flagType: 'invalid_address', label: 'Invalid Address', count: invalidAddress, severity: 'medium' as const },
        { flagType: 'price_issues', label: 'Price Issues', count: priceIssues, severity: 'medium' as const },
    ].filter(flag => flag.count > 0);
}

// ============================================
// RETURN ORDER ANALYSIS
// ============================================

export interface ReturnReasonMetrics {
    reason: string;
    count: number;
    percentage: number;
    totalAmount: number;
    avgAmount: number;
    topCity?: string;
}

/** The reason of a return whose notes record none; the screen names it in the page's language. */
export const NO_RETURN_REASON = "";

export interface ReturnAnalyticsMetrics {
    totalReturns: number;
    totalReturnValue: number;
    returnRate: number; // Returns / (Delivered + Completed) * 100
    avgReturnValue: number;
    returnsByReason: ReturnReasonMetrics[];
    returnsByCity: { city: string; count: number; totalAmount: number }[];
    returnTrend: 'up' | 'down' | 'stable';
}

/**
 * Return/refund analytics for one range: `returnOrders` are the range's return orders, `salesOrders` its sales orders.
 */
export function calculateReturnAnalytics(
    returnOrders: ReportOrder[],
    salesOrders: ReportOrder[]
): ReturnAnalyticsMetrics {
    // Delivered/completed sales orders of the same range, for the return rate
    const deliveredOrders = salesOrders.filter(o =>
        o.status === 'delivered' || o.status === 'completed'
    );

    const totalReturns = returnOrders.length;

    // Return value is stored as negative, so we use Math.abs
    const totalReturnValue = returnOrders.reduce((sum, o) =>
        sum + Math.abs(Number(o.price) || 0), 0
    );

    const avgReturnValue = totalReturns > 0 ? totalReturnValue / totalReturns : 0;

    // Return rate = returns / delivered orders
    const returnRate = deliveredOrders.length > 0
        ? (totalReturns / deliveredOrders.length) * 100
        : 0;

    // Parse return reasons from notes field
    // Format: "استرجاع: {reason} | ..." or just use notes directly
    const reasonCounts: Record<string, {
        count: number;
        totalAmount: number;
        cities: Record<string, number>
    }> = {};

    const cityCounts: Record<string, { count: number; totalAmount: number }> = {};

    returnOrders.forEach(order => {
        // Extract reason from notes (format: "استرجاع: REASON | ...")
        let reason = NO_RETURN_REASON;
        if (order.notes) {
            const match = order.notes.match(/استرجاع:\s*([^|]+)/);
            if (match && match[1]) {
                reason = match[1].trim();
            }
        }

        const city = order.city || "غير محدد";
        const amount = Math.abs(Number(order.price) || 0);

        // Aggregate by reason
        if (!reasonCounts[reason]) {
            reasonCounts[reason] = { count: 0, totalAmount: 0, cities: {} };
        }
        reasonCounts[reason].count++;
        reasonCounts[reason].totalAmount += amount;
        reasonCounts[reason].cities[city] = (reasonCounts[reason].cities[city] || 0) + 1;

        // Aggregate by city
        if (!cityCounts[city]) {
            cityCounts[city] = { count: 0, totalAmount: 0 };
        }
        cityCounts[city].count++;
        cityCounts[city].totalAmount += amount;
    });

    // Build returns by reason with percentages
    const returnsByReason: ReturnReasonMetrics[] = Object.entries(reasonCounts)
        .map(([reason, data]) => {
            const topCity = Object.entries(data.cities)
                .sort((a, b) => b[1] - a[1])[0]?.[0];

            return {
                reason,
                count: data.count,
                percentage: totalReturns > 0 ? (data.count / totalReturns) * 100 : 0,
                totalAmount: data.totalAmount,
                avgAmount: data.count > 0 ? data.totalAmount / data.count : 0,
                topCity,
            };
        })
        .sort((a, b) => b.count - a.count);

    // Build returns by city
    const returnsByCity = Object.entries(cityCounts)
        .map(([city, data]) => ({
            city,
            count: data.count,
            totalAmount: data.totalAmount,
        }))
        .sort((a, b) => b.count - a.count);

    return {
        totalReturns,
        totalReturnValue,
        returnRate,
        avgReturnValue,
        returnsByReason,
        returnsByCity,
        returnTrend: 'stable', // Would need historical data for actual trend
    };
}

