import type { ReportOrder } from "@/lib/analytics/report-order-facts";

/** The period against the one before it: orders, delivery rate, money from delivered orders and time to deliver. */
export interface PeriodComparisonMetrics {
    current: {
        totalOrders: number;
        deliveredOrders: number;
        rejectedOrders: number;
        /** delivered ÷ (delivered + rejected); null when nothing in the period was delivered or rejected yet. */
        deliveryRate: number | null;
        totalRevenue: number;
        /** Hours from created to delivered; null when nothing in the period was delivered yet. */
        avgProcessingTime: number | null;
    };
    previous: {
        totalOrders: number;
        deliveredOrders: number;
        rejectedOrders: number;
        /** delivered ÷ (delivered + rejected); null when nothing in the period was delivered or rejected yet. */
        deliveryRate: number | null;
        totalRevenue: number;
        /** Hours from created to delivered; null when nothing in the period was delivered yet. */
        avgProcessingTime: number | null;
    };
    changes: {
        orders: number; // percentage change
        /** Points; null when either period has no rate. */
        deliveryRate: number | null;
        revenue: number;
        /** Percent; null when either period has no processing time. */
        avgProcessingTime: number | null;
    };
}

/**
 * Calculate period comparison metrics
 */
export function calculatePeriodComparison(
    currentOrders: ReportOrder[],
    previousOrders: ReportOrder[]
): PeriodComparisonMetrics {
    // Calculate metrics for each period
    const calculateMetrics = (orderList: ReportOrder[]) => {
        const total = orderList.length;
        const delivered = orderList.filter(o =>
            o.status === 'delivered' || o.status === 'completed'
        ).length;
        const rejected = orderList.filter(o => o.status === 'rejected').length;
        const revenue = orderList
            .filter(o => o.status === 'delivered' || o.status === 'completed')
            .reduce((sum, o) => sum + (o.price || 0), 0);

        // Calculate average processing time
        const processingTimes: number[] = [];
        orderList.forEach(o => {
            if (o.delivered_at) {
                const created = new Date(o.created_at);
                const deliveredAt = new Date(o.delivered_at);
                const hours = (deliveredAt.getTime() - created.getTime()) / (1000 * 60 * 60);
                if (hours > 0 && hours < 720) {
                    processingTimes.push(hours);
                }
            }
        });

        // No delivered order means no processing time, not 0 hours (critic r18: «0 ساعة» with a green trend).
        const avgProcessingTime = processingTimes.length > 0
            ? processingTimes.reduce((a, b) => a + b, 0) / processingTimes.length
            : null;

        return {
            totalOrders: total,
            deliveredOrders: delivered,
            rejectedOrders: rejected,
            // delivered ÷ (delivered + rejected): the KPI card's rule, so one page never shows two
            // different "delivery rates". Null, not 0%, while nothing has finished.
            deliveryRate: delivered + rejected > 0 ? (delivered / (delivered + rejected)) * 100 : null,
            totalRevenue: revenue,
            avgProcessingTime,
        };
    };

    const current = calculateMetrics(currentOrders);
    const previous = calculateMetrics(previousOrders);

    // Calculate percentage changes
    const calcChange = (curr: number, prev: number) => {
        if (prev === 0) return 0; // no baseline: no trend
        return ((curr - prev) / prev) * 100;
    };

    const changes = {
        orders: calcChange(current.totalOrders, previous.totalOrders),
        // Absolute difference for rates; no trend unless both periods have one.
        deliveryRate: current.deliveryRate !== null && previous.deliveryRate !== null ? current.deliveryRate - previous.deliveryRate : null,
        revenue: calcChange(current.totalRevenue, previous.totalRevenue),
        avgProcessingTime: current.avgProcessingTime !== null && previous.avgProcessingTime !== null
            ? calcChange(current.avgProcessingTime, previous.avgProcessingTime)
            : null,
    };

    return { current, previous, changes };
}
