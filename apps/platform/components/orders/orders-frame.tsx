"use client";

import { Profiler, Suspense, useEffect, type ReactNode } from "react";
import { OrderSearchParamSync } from "@/components/orders/order-search-param-sync";
import { OrdersCreateDialog } from "@/components/orders/orders-create-dialog";
import { OrdersProvider } from "@/components/providers/orders-provider";
import { perfTrace } from "@/lib/perf-trace";

/**
 * What the orders page of either screen stands in: the order book, mounted per
 * route (see OrdersProvider), the link's `?search=` and the New order dialog.
 *
 * One tree for both screens: when the window crosses 768 px (an iPad in Split
 * View, a narrower browser window) only the page inside the Profiler swaps, so
 * the order book and the New order dialog, with what is typed in it, stay
 * mounted.
 */
export function OrdersFrame({ phone, children }: { phone: boolean; children: ReactNode }) {
    // Load tracing (lib/perf-trace.ts): each visit is measured from the click
    // that opened it, or from navigation start on a hard load.
    useEffect(() => {
        perfTrace.beginRoute("orders");
    }, []);

    return (
        <OrdersProvider>
            {/* Suspense: useSearchParams opts the subtree out of static rendering,
                and only this null-rendering sync needs it. */}
            <Suspense fallback={null}>
                <OrderSearchParamSync />
            </Suspense>
            <Profiler id={phone ? "orders-mobile" : "orders"} onRender={perfTrace.reactCommit}>
                {children}
            </Profiler>
            <OrdersCreateDialog />
        </OrdersProvider>
    );
}
