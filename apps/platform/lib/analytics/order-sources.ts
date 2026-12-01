import type { ReportOrder } from "./report-order-facts";

// =============================================
// WHERE ORDERS COME FROM
//
// One list for «منين تجي الطلبات»: an order that carries an ad channel is
// counted under that channel, and every other order under the system that
// entered it (the store, WhatsApp, by hand...). Each order lands in exactly one
// row, so the rows add up to the period's orders. Two cards used to say this
// twice, one by ad network (leaving most orders in «unattributed») and one by
// entry system (saying «lightfunnels» for every paid order).
// =============================================

/** Money is counted only where it landed: delivered or completed, as on the dashboard. */
const DELIVERED = new Set(["delivered", "completed"]);

export interface OrderSourceRow {
    /** Which kind of key this row is: the ad network the customer clicked, or the system that entered the order. */
    kind: "channel" | "source";
    key: string;
    orders: number;
    delivered: number;
    rejected: number;
    /** Money from delivered orders; null when the viewer may not see money. */
    revenue: number | null;
    /** delivered ÷ (delivered + rejected); null until something has resolved. */
    deliveryRate: number | null;
    /** Money per order of the row; null without money access. */
    perOrder: number | null;
    /** Share of all the period's orders, 0 to 100. */
    share: number;
}

export interface OrderSources {
    rows: OrderSourceRow[];
    totalOrders: number;
    /** Null when the viewer may not see money. */
    totalRevenue: number | null;
    /** Share of orders that carry an ad channel, 0 to 100. */
    adShare: number;
}

interface Accumulator {
    kind: OrderSourceRow["kind"];
    key: string;
    orders: number;
    delivered: number;
    rejected: number;
    revenue: number;
}

/** Rows ranked by money landed (by orders without money access), largest first. */
export function calculateOrderSources(orders: ReportOrder[], includeMoney: boolean): OrderSources {
    const groups = new Map<string, Accumulator>();
    let adOrders = 0;
    let totalRevenue = 0;

    for (const order of orders) {
        const channel = order.ad_channel?.trim() || null;
        const kind = channel ? "channel" : "source";
        const key = channel ?? (order.source?.trim() || "other");
        const id = `${kind}:${key}`;
        const group = groups.get(id) ?? { kind, key, orders: 0, delivered: 0, rejected: 0, revenue: 0 };
        groups.set(id, group);
        group.orders += 1;
        if (channel) adOrders += 1;
        if (DELIVERED.has(order.status)) {
            group.delivered += 1;
            const price = Number(order.price) || 0;
            group.revenue += price;
            totalRevenue += price;
        } else if (order.status === "rejected") {
            group.rejected += 1;
        }
    }

    const total = orders.length;
    const rows = [...groups.values()]
        .sort((a, b) => (includeMoney ? b.revenue - a.revenue : 0) || b.orders - a.orders)
        .map((g): OrderSourceRow => {
            const resolved = g.delivered + g.rejected;
            return {
                kind: g.kind,
                key: g.key,
                orders: g.orders,
                delivered: g.delivered,
                rejected: g.rejected,
                revenue: includeMoney ? g.revenue : null,
                deliveryRate: resolved > 0 ? (g.delivered / resolved) * 100 : null,
                perOrder: includeMoney ? Math.round(g.revenue / g.orders) : null,
                share: total > 0 ? (g.orders / total) * 100 : 0,
            };
        });

    return {
        rows,
        totalOrders: total,
        totalRevenue: includeMoney ? totalRevenue : null,
        adShare: total > 0 ? (adOrders / total) * 100 : 0,
    };
}
