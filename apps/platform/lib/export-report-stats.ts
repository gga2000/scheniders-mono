import type { Order } from "@/types/order";
import { isRealizedRevenue } from "@/lib/order-revenue";
import { orderPlace } from "@/lib/order-report-text";

type StatsOrder = Pick<Order, "status" | "is_return" | "price" | "delivery_fee" | "city" | "governorate_code" | "payment_status"> & {
    is_test?: boolean | null;
};

export interface ExportReportStats {
    total: number;
    /** Money earned: delivered and completed orders only, never returns or tests. */
    totalRevenue: number;
    /** Orders whose price is in totalRevenue. */
    realizedOrders: number;
    /** The delivery fee charged on those same orders, collected for the courier. */
    totalDeliveryFees: number;
    /**
     * What customers paid in total on those orders: price plus delivery fee.
     * The fee is never inside the price, so "revenue minus fees" understated
     * revenue; this line replaces it (money-rules board R2, 2026-11-15).
     */
    customersPaid: number;
    /** Sales the customer took at the door (doorOutcome). */
    delivered: number;
    /** Sales the customer refused at the door (doorOutcome). */
    rejected: number;
    deliveryRate: number;
    rejectionRate: number;
    /** Revenue per earned order. */
    avgOrderValue: number;
    /** Per governorate (lib/order-report-text orderPlace: its Arabic name, "" for none), most orders first. */
    byCity: { city: string; total: number; delivered: number; rejected: number; revenue: number; deliveryRate: number }[];
    byPayment: Record<string, { count: number; revenue: number }>;
}

/**
 * A sale's answer at the door, the one the delivery rate is made of
 * (lib/analytics/delivery-rate): taken or refused, or null while there is no
 * answer. A refund order is not a sale: its `rejected` is a refund that
 * failed («فشل الاسترجاع» on its row), not a customer refusing a parcel, and
 * counting it made the same file show no refused order in its status table
 * while its rejection rate and its governorates' «مرفوض» column counted one.
 * A test order is never a delivery. Finances counts both the same way
 * (hooks/use-finance-overview).
 */
function doorOutcome(order: Pick<StatsOrder, "status" | "is_return" | "is_test">): "delivered" | "rejected" | null {
    if (order.is_return || order.is_test) return null;
    if (order.status === "delivered" || order.status === "completed") return "delivered";
    if (order.status === "rejected") return "rejected";
    return null;
}

/**
 * The numbers on the PDF and Excel exports. Both files used to add up the
 * price of every order in the range, so a month with 30 refused and 10
 * cancelled orders out of 100 reported 2.5M revenue for 1.5M earned, and
 * "Net revenue" took the delivery charge off twice when an order carried both
 * delivery_fee and delivery_cost. Revenue now follows lib/order-revenue.ts,
 * the same rule as Finances and the dashboard.
 */
export function exportReportStats(orders: readonly StatsOrder[]): ExportReportStats {
    const byCityMap: Record<string, { total: number; delivered: number; rejected: number; revenue: number }> = {};
    const byPayment: Record<string, { count: number; revenue: number }> = {};
    let totalRevenue = 0;
    let realizedOrders = 0;
    let totalDeliveryFees = 0;
    let delivered = 0;
    let rejected = 0;

    for (const order of orders) {
        const outcome = doorOutcome(order);
        if (outcome === "delivered") delivered++;
        if (outcome === "rejected") rejected++;
        const realized = isRealizedRevenue(order);
        const earned = realized ? Number(order.price) || 0 : 0;
        if (realized) {
            totalRevenue += earned;
            realizedOrders++;
            totalDeliveryFees += Number(order.delivery_fee) || 0;
        }

        // One line per governorate, whether the order stored its name or its code;
        // "" for an order that names none, which the file labels in its own language.
        const city = orderPlace(order);
        const c = (byCityMap[city] ??= { total: 0, delivered: 0, rejected: 0, revenue: 0 });
        c.total++;
        c.revenue += earned;
        if (outcome === "delivered") c.delivered++;
        if (outcome === "rejected") c.rejected++;

        const pay = (byPayment[order.payment_status || "pending"] ??= { count: 0, revenue: 0 });
        pay.count++;
        pay.revenue += earned;
    }

    const shipped = delivered + rejected;
    const byCity = Object.entries(byCityMap)
        .map(([city, data]) => ({
            city,
            ...data,
            deliveryRate: data.delivered + data.rejected > 0 ? (data.delivered / (data.delivered + data.rejected)) * 100 : 0,
        }))
        .sort((a, b) => b.total - a.total);

    return {
        total: orders.length,
        totalRevenue,
        realizedOrders,
        totalDeliveryFees,
        customersPaid: totalRevenue + totalDeliveryFees,
        delivered,
        rejected,
        deliveryRate: shipped > 0 ? (delivered / shipped) * 100 : 0,
        rejectionRate: shipped > 0 ? (rejected / shipped) * 100 : 0,
        avgOrderValue: realizedOrders > 0 ? totalRevenue / realizedOrders : 0,
        byCity,
        byPayment,
    };
}
