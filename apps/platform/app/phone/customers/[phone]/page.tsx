"use client";

import { Suspense, use } from "react";
import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";
import { PhoneCustomerOutline } from "@/components/mobile/customers/customer-outline";
import { PhoneCustomerPage } from "@/components/mobile/customers/phone-customer-page";
import { useIsMobile } from "@/hooks/use-mobile";
import { opensFullCustomers } from "@/lib/customers/full-page";
import { PageSkeleton } from "@scheniders/ui/skeletons";

// The computer's page: asked for by name, and for a phone turned sideways (lib/phone-route.ts).
const CustomerProfilePage = dynamic(() => import("@/app/customers/[phone]/page"), { loading: () => <PageSkeleton /> });

interface RouteProps { params: Promise<{ phone: string }> }

/** /customers/<phone> on a phone. */
export default function PhoneCustomerRoute(props: RouteProps) {
    return (
        <Suspense fallback={<PhoneCustomerOutline />}>
            <Entry {...props} />
        </Suspense>
    );
}

function Entry({ params }: RouteProps) {
    const { phone } = use(params);
    const isMobile = useIsMobile();
    const full = opensFullCustomers(useSearchParams());
    return isMobile && !full ? <PhoneCustomerPage key={phone} phone={decodeURIComponent(phone)} /> : <CustomerProfilePage params={params} />;
}
