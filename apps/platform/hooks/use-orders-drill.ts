"use client";

import { useEffect, useRef } from "react";
import { drillDays } from "@/lib/orders-date-label";
import { useOrderStore } from "@/store/use-order-store";
import type { OrderFilters } from "@/types/order";

interface UseOrdersDrillOptions {
    /** The saved filter has replaced the seed (useOrderFilterState). */
    filtersSettled: boolean;
    setFilters: (update: (prev: OrderFilters) => OrderFilters) => void;
}

/** Shows the list a link or another part of the app asked the orders page for, on the computer and on phones. */
export function useOrdersDrill({ filtersSettled, setFilters }: UseOrdersDrillOptions): void {
    // Apply drill-through params from the dashboard (?status=, ?city=, ?product=)
    // once the saved filter has loaded. Applied any earlier, they were overwritten
    // by the saved filter (the link did nothing) and, before auth, persisted under
    // the anonymous key. DV-D2: city and product exist in OrderFilters but were
    // never read from the URL, so the dashboard could only hand over a status.
    // `?search=` is applied by OrderSearchParamSync.
    const drillParamsApplied = useRef(false);
    useEffect(() => {
        if (!filtersSettled || drillParamsApplied.current || typeof window === 'undefined') return;
        drillParamsApplied.current = true;
        const params = new URLSearchParams(window.location.search);
        const statusParam = params.get('status');
        const cityParam = params.get('city');
        const productParam = params.get('product');
        // `?stuck=1` (the Finances page's stuck parcels): the In transit tab over
        // every date, with the stuck filter on, as the chip's own toggle does.
        const stuckParam = params.get('stuck') === '1';
        // `?queue=back` (the Finances page's refused parcels Prime is bringing
        // back): the «راجع» queue, which already spans every date.
        const backParam = params.get('queue') === 'back';
        // The days the dashboard counted (ordersDrillQuery). Without them the
        // list kept the merchant's own date filter and opened empty.
        const days = drillDays(params);
        if (stuckParam) {
            setFilters(prev => ({ ...prev, status: 'in_transit', dateFrom: undefined, dateTo: undefined }));
            useOrderStore.getState().setFilterStuckTransit(true);
            return;
        }
        if (backParam) {
            useOrderStore.getState().setPrimeQueue('back');
            return;
        }
        if (!statusParam && !cityParam && !productParam && !days) return;
        setFilters(prev => ({
            ...prev,
            ...(statusParam ? { status: statusParam as OrderFilters['status'] } : {}),
            ...(cityParam ? { city: cityParam } : {}),
            ...(productParam ? { product: productParam } : {}),
            ...(days ? { dateFrom: days.from, dateTo: days.to } : {}),
        }));
        if (days) useOrderStore.getState().setDatePreset(days.preset);
    }, [filtersSettled, setFilters]);

    // The same from inside the app (the bell's «افتحها» on new orders waiting):
    // a URL the page already holds would not apply again, a request does.
    const ordersDrillRequest = useOrderStore(s => s.ordersDrillRequest);
    useEffect(() => {
        if (!filtersSettled || !ordersDrillRequest) return;
        useOrderStore.getState().requestOrdersDrill(null);
        setFilters(prev => ({
            ...prev,
            status: ordersDrillRequest.status as OrderFilters['status'],
            ...(ordersDrillRequest.keepDates ? {} : { dateFrom: undefined, dateTo: undefined }),
        }));
        if (!ordersDrillRequest.keepDates) useOrderStore.getState().setDatePreset(null);
    }, [filtersSettled, ordersDrillRequest, setFilters]);
}
