"use client";

import type { ReactNode } from "react";
import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import { OrdersFrame } from "@/components/orders/orders-frame";
import { useIsMobile } from "@/hooks/use-mobile";

// Only a narrow window renders it, so desktop never downloads the mobile orders
// tree (audit R1 speed #9). A phone has its own route: app/phone/orders.
const MobileOrdersPage = dynamic(() => import("@/components/mobile/orders/MobileOrdersPage").then((m) => ({ default: m.MobileOrdersPage })));

export default function OrdersLayout({ children }: { children: ReactNode }) {
    const isMobile = useIsMobile();
    const pathname = usePathname();

    // /orders/trash lists deleted orders from the server and does not pay for the order book.
    if (!isMobile && pathname !== "/orders") return <>{children}</>;

    return <OrdersFrame phone={isMobile}>{isMobile ? <MobileOrdersPage /> : children}</OrdersFrame>;
}
