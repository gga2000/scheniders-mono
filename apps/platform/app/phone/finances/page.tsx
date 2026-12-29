"use client";

import { Suspense } from "react";
import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";
import { MoneyOutline } from "@/components/mobile/finances/money-outline";
import { PhoneMoneyPage } from "@/components/mobile/finances/phone-money-page";
import { useIsMobile } from "@/hooks/use-mobile";
import { opensFullPage } from "@/lib/phone-app";
import { PageSkeleton } from "@scheniders/ui/skeletons";

// The computer's page: asked for by name, and for a phone turned sideways (lib/phone-route.ts).
const FinancesPage = dynamic(() => import("@/app/finances/page"), { loading: () => <PageSkeleton /> });

/** /finances on a phone. */
export default function PhoneMoneyRoute() {
    return (
        <Suspense fallback={<MoneyOutline />}>
            <Entry />
        </Suspense>
    );
}

function Entry() {
    const isMobile = useIsMobile();
    const full = opensFullPage(useSearchParams());
    return isMobile && !full ? <PhoneMoneyPage /> : <FinancesPage />;
}
