"use client";

import React, { Profiler, Suspense, useEffect } from "react";
import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import { useViewport } from "@/hooks/use-viewport";
import { OrderSearchParamSync } from "@/components/orders/order-search-param-sync";
import { OrdersProvider } from "@/components/providers/orders-provider";
import { OrdersCreateDialog } from "@/components/orders/orders-create-dialog";
import { perfTrace } from "@/lib/perf-trace";

// Only phones render it, so desktop never downloads the mobile orders tree
// (audit R1 speed #9).
const MobileOrdersPage = dynamic(() => import("@/components/mobile/orders/MobileOrdersPage").then((m) => ({ default: m.MobileOrdersPage })));

export default function OrdersLayout({
    children,
}: {
    children: React.ReactNode;
}) {
    const { isMobile } = useViewport();
    const pathname = usePathname();

    // Load tracing (lib/perf-trace.ts): each visit is measured from the click
    // that opened it, or from navigation start on a hard load.
    useEffect(() => {
        perfTrace.beginRoute("orders");
    }, []);

    // Feature flag - keep false by default to ensure no disruption to desktop users
    const ENABLE_MOBILE = true;

    // `?search=` applies to both layouts. Suspense: useSearchParams opts the
    // subtree out of static rendering, and only this null-rendering sync needs it.
    const searchParamSync = (
        <Suspense fallback={null}>
            <OrderSearchParamSync />
        </Suspense>
    );

    // The order book is mounted per route (see OrdersProvider), and here only
    // for what reads it: the orders list, the mobile orders page and the
    // `?search=` sync. /orders/trash lists deleted orders from the server and
    // does not pay for the window.
    const wide = !(isMobile && ENABLE_MOBILE);
    if (wide && pathname !== "/orders") return <>{children}</>;

    // One tree for both layouts: when the window crosses 768 px (an iPad in
    // Split View, a narrower browser window) only the page inside the Profiler
    // swaps, so the order book and the New order dialog, with what is typed in
    // it, stay mounted. The wide page is exactly what existed before.
    return (
        <OrdersProvider>
            {searchParamSync}
            <Profiler id={wide ? "orders" : "orders-mobile"} onRender={perfTrace.reactCommit}>
                {wide ? children : <MobileOrdersPage />}
            </Profiler>
            <OrdersCreateDialog />
        </OrdersProvider>
    );
}
