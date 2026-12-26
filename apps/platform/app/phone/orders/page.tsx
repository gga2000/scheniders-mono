"use client";

import dynamic from "next/dynamic";
import { MobileOrdersPage } from "@/components/mobile/orders/MobileOrdersPage";
import { OrdersFrame } from "@/components/orders/orders-frame";
import { useIsMobile } from "@/hooks/use-mobile";
import { PageSkeleton } from "@scheniders/ui/skeletons";

// A phone turned sideways has room for the computer's page (lib/phone-route.ts).
const OrdersPage = dynamic(() => import("@/app/orders/page"), { loading: () => <PageSkeleton /> });

/** /orders on a phone. */
export default function PhoneOrdersPage() {
    const isMobile = useIsMobile();
    return <OrdersFrame phone={isMobile}>{isMobile ? <MobileOrdersPage /> : <OrdersPage />}</OrdersFrame>;
}
