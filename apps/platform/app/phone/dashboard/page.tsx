"use client";

import dynamic from "next/dynamic";
import { MobileDashboardPage } from "@/components/mobile/dashboard/MobileDashboardPage";
import { useDashboardRefresh } from "@/hooks/use-dashboard-metrics-query";
import { useHomeTracking } from "@/hooks/use-home-tracking";
import { useIsMobile } from "@/hooks/use-mobile";
import { PageSkeleton } from "@scheniders/ui/skeletons";

// A phone turned sideways has room for the computer's page (lib/phone-route.ts).
const Home = dynamic(() => import("@/app/dashboard/page"), { loading: () => <PageSkeleton /> });

/** /dashboard on a phone. */
export default function PhoneHomePage() {
    return useIsMobile() ? <PhoneHome /> : <Home />;
}

function PhoneHome() {
    useDashboardRefresh();
    useHomeTracking(true);
    return <MobileDashboardPage />;
}
