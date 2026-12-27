import { ordersDrillQuery } from "@/lib/analytics/dashboard-calculations";
import { workQueueFromStatusCounts } from "@/lib/analytics/dashboard-work-queue";
import { STUCK_ORDERS_HREF } from "@/lib/orders/stuck-in-transit";

export interface HomeNeed {
    id: "new" | "contacted" | "confirmed" | "stuck";
    count: number;
    /** The orders it counts. The first two open one after another instead (lib/orders/order-run.ts). */
    href: string;
}

/**
 * What waits for the merchant, in the order it is best done, on a phone's Home.
 * The counts are those of the lists the lines open: the status tabs' own, and
 * the late parcels' (lib/orders/stuck-in-transit.ts).
 */
export function homeNeeds(statusCounts: unknown, stuck: number): HomeNeed[] {
    const queue = workQueueFromStatusCounts(statusCounts);
    const needs: HomeNeed[] = [
        { id: "new", count: queue.newOrders, href: "/orders" },
        { id: "contacted", count: queue.contactedOrders, href: "/orders" },
        { id: "confirmed", count: queue.confirmedOrders, href: `/orders?${ordersDrillQuery("confirmed", "all")}` },
        { id: "stuck", count: stuck, href: STUCK_ORDERS_HREF },
    ];
    return needs.filter((need) => need.count > 0);
}
