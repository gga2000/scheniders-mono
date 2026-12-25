"use client";

import { Suspense } from "react";
import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";
import { CustomersOutline } from "@/components/mobile/customers/customers-outline";
import { PhoneCustomersPage } from "@/components/mobile/customers/phone-customers-page";
import { useIsMobile } from "@/hooks/use-mobile";
import { opensFullCustomers } from "@/lib/customers/full-page";
import { PageSkeleton } from "@scheniders/ui/skeletons";

// The computer's page: asked for by name, and for a phone turned sideways (lib/phone-route.ts).
const CustomersPage = dynamic(() => import("@/app/customers/page"), { loading: () => <PageSkeleton /> });

/** /customers on a phone. */
export default function PhoneCustomersRoute() {
    return (
        <Suspense fallback={<CustomersOutline />}>
            <Entry />
        </Suspense>
    );
}

function Entry() {
    const isMobile = useIsMobile();
    const full = opensFullCustomers(useSearchParams());
    return isMobile && !full ? <PhoneCustomersPage /> : <CustomersPage />;
}
