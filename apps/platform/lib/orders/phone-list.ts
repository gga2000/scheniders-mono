import { orderMatchesRiskLevel } from "@/lib/order-filter-utils";
import { isScheduleDue } from "@/lib/order-format-utils";
import { sortMobileList } from "@/lib/orders/list-sort";
import type { Order, RiskLevel } from "@/types/order";

/** What the phone's tools narrow the list to, after the shared filter (useOrderFilters). */
export interface PhoneListPicks {
    riskLevel: RiskLevel | undefined;
    dueToday: boolean;
    duplicatesOnly: boolean;
    stuckOnly: boolean;
}

export interface PhoneListFacts {
    /**
     * What the rows are: the orders of the picked days, the open Prime queue
     * (already in the order its work goes), or what a search found in the
     * whole book (best match first).
     */
    rowsAre: "days" | "queue" | "found";
    /** Orders on the road too long (useStuckInTransit). */
    stuckIds: ReadonlySet<string>;
    /** How many orders the customer behind a number has. */
    ordersOf: (phone: string) => number;
}

/**
 * The phone's orders list: the computer list's own rules for each pick, then
 * its order. What a search found is shown as it came: it answers from every
 * day and status, and sorting it by date buried the order that was asked for.
 */
export function phoneOrdersList(rows: readonly Order[], picks: PhoneListPicks, { rowsAre, stuckIds, ordersOf }: PhoneListFacts): Order[] {
    if (rowsAre === "found") return [...rows];
    const { riskLevel } = picks;
    const kept = rows.filter((order) =>
        (!riskLevel || orderMatchesRiskLevel(order, riskLevel))
        && (!picks.dueToday || isScheduleDue(order.status, order.scheduled_date))
        && (!picks.duplicatesOnly || ordersOf(order.phone) > 1)
        && (!picks.stuckOnly || stuckIds.has(order.id)));
    return rowsAre === "queue" ? kept : sortMobileList(kept);
}

/** Whether any pick narrows the list: a part of the list loaded early would then show the wrong rows. */
export function hasPhonePicks({ riskLevel, dueToday, duplicatesOnly, stuckOnly }: PhoneListPicks): boolean {
    return riskLevel !== undefined || dueToday || duplicatesOnly || stuckOnly;
}
