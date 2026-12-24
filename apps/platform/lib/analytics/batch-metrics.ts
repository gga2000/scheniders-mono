import type { PrintBatch } from "@/lib/supabase";

/** Pure batch maths for the Reports page; the hook only fetches. */

/** An order named in a batch, as it stands now. */
export interface BatchOrder {
    status: string;
    price: number | null;
    city: string | null;
}

export interface BatchMetrics {
    id: string;
    name: string;
    createdAt: Date;
    orderCount: number;
    totalValue: number;
    cities: string[];
    /** delivered / (delivered + rejected), the same rule as every other Reports rate. */
    deliveryRate: number;
    rejectionRate: number;
    delivered: number;
    rejected: number;
    avgDeliveryTime: number; // hours
    status: "pending" | "in_progress" | "completed" | "mixed";
}

export interface BatchAnalyticsSummary {
    totalBatches: number;
    /** Orders printed in the period: one printed again in a later batch counts once. */
    totalOrders: number;
    /** What those orders are worth at their prices now. */
    totalValue: number;
    /** What one batch held when it was printed, on average; a reprint is part of its batch. */
    avgOrdersPerBatch: number;
    avgBatchValue: number;
    /** Pooled over every outcome in the period, so a 2-order batch does not weigh like a 200-order one. */
    avgDeliveryRate: number;
    topCities: { city: string; count: number }[];
}

/**
 * `orders` holds only live orders (deleted ones and abandoned carts are not fetched), so an id
 * missing from it is left out of the batch's counts instead of reading as an unfinished order.
 */
export function calculateBatchMetrics(
    batches: PrintBatch[],
    orders: ReadonlyMap<string, BatchOrder>
): BatchMetrics[] {
    return batches.map(batch => {
        const liveIds = (batch.order_ids || []).filter(id => orders.has(id));
        let delivered = 0;
        let rejected = 0;
        for (const id of liveIds) {
            const status = orders.get(id)?.status;
            if (status === "delivered" || status === "completed") delivered++;
            if (status === "rejected") rejected++;
        }
        const decided = delivered + rejected;
        const total = liveIds.length;

        let status: BatchMetrics["status"] = "pending";
        if (delivered === total && total > 0) status = "completed";
        else if (delivered > 0 && rejected > 0) status = "mixed";
        else if (delivered > 0 || rejected > 0) status = "in_progress";

        return {
            id: batch.id,
            name: batch.name,
            createdAt: new Date(batch.created_at),
            orderCount: batch.order_count,
            totalValue: batch.total_value || 0,
            cities: batch.cities || [],
            deliveryRate: decided > 0 ? (delivered / decided) * 100 : 0,
            rejectionRate: decided > 0 ? (rejected / decided) * 100 : 0,
            delivered,
            rejected,
            avgDeliveryTime: 0,
            status,
        };
    });
}

/**
 * The period's totals. `orders` is every live order the batches name, each
 * once: a batch keeps the count and value it was printed with, so adding the
 * batches up counted an order again each time its label was printed again.
 */
export function summarizeBatches(batches: BatchMetrics[], orders: ReadonlyMap<string, BatchOrder>): BatchAnalyticsSummary {
    let totalValue = 0;
    let delivered = 0;
    let rejected = 0;
    const cityCount = new Map<string, number>();
    for (const order of orders.values()) {
        totalValue += order.price ?? 0;
        if (order.status === "delivered" || order.status === "completed") delivered++;
        if (order.status === "rejected") rejected++;
        if (order.city) cityCount.set(order.city, (cityCount.get(order.city) ?? 0) + 1);
    }
    const topCities = [...cityCount.entries()]
        .map(([city, count]) => ({ city, count }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 5);

    const totalBatches = batches.length;
    const average = (sum: number) => (totalBatches > 0 ? sum / totalBatches : 0);
    return {
        totalBatches,
        totalOrders: orders.size,
        totalValue,
        avgOrdersPerBatch: average(batches.reduce((sum, b) => sum + b.orderCount, 0)),
        avgBatchValue: average(batches.reduce((sum, b) => sum + b.totalValue, 0)),
        avgDeliveryRate: delivered + rejected > 0 ? (delivered / (delivered + rejected)) * 100 : 0,
        topCities,
    };
}
