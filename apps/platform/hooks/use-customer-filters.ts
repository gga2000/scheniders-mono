"use client";

import { useMemo } from "react";
import type { CustomerChipFilters, useCustomerUrlState } from "@/hooks/use-customer-url-state";
import type { PaginatedCustomerFilters } from "@/hooks/use-paginated-customers";
import { usePlanFeature } from "@/hooks/use-plan-feature";
import type { LaneSegment, RiskFilter, ValueFilter } from "@/lib/customers/segments";

/** What the Customers list asks the server for, from the address and what the shop's plan opens. */
export function useCustomerFilters(state: ReturnType<typeof useCustomerUrlState>["state"], chips: CustomerChipFilters) {
    // Value and risk views are Team's (customers.insights): on Start a link to one opens the whole list; Blocked stays open.
    const insights = usePlanFeature("customers.insights");
    const valueFilter: ValueFilter = !insights.allowed ? "all" : chips.lane === "vipsQuiet" ? "vip" : chips.value;
    const riskFilter: RiskFilter = !insights.allowed && chips.risk !== "blocked" ? "all" : chips.risk;
    const laneFilter: LaneSegment | null = !insights.allowed && chips.lane === "vipsQuiet" ? null : chips.lane;

    const filters = useMemo(() => {
        const f: PaginatedCustomerFilters = {
            search: state.search,
            tagId: state.tagId,
            sortBy: state.sortBy,
            sortOrder: state.sortOrder,
            valueFilter: valueFilter === "all" ? undefined : valueFilter,
            riskFilter: riskFilter === "all" ? undefined : riskFilter,
        };
        // Cohort views filter server-side (exact across the whole cohort).
        if (laneFilter === "vipsQuiet") { f.valueFilter = "vip"; f.lastOrderBeforeDays = 30; }
        else if (laneFilter === "new") { f.firstOrderWithinDays = 30; }
        else if (laneFilter === "firstDelivery") { f.firstDeliveryPending = true; }
        return f;
    }, [state.search, state.tagId, state.sortBy, state.sortOrder, valueFilter, riskFilter, laneFilter]);

    const filtered = !!(state.search || state.tagId || filters.valueFilter || filters.riskFilter || laneFilter);

    return { insights, valueFilter, riskFilter, laneFilter, filters, filtered };
}
