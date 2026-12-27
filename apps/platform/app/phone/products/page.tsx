"use client";

import { Suspense } from "react";
import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";
import { PhoneProductsPage } from "@/components/mobile/products/phone-products-page";
import { ProductsOutline } from "@/components/mobile/products/products-outline";
import { useIsMobile } from "@/hooks/use-mobile";
import { opensFullProducts } from "@/lib/products/full-page";
import { PageSkeleton } from "@scheniders/ui/skeletons";

// The computer's page: a link that names one of its tabs or filters, and a phone turned sideways (lib/phone-route.ts).
const ProductsPage = dynamic(() => import("@/app/products/page"), { loading: () => <PageSkeleton /> });

/** /products on a phone. */
export default function PhoneProductsRoute() {
    return (
        <Suspense fallback={<ProductsOutline />}>
            <Entry />
        </Suspense>
    );
}

function Entry() {
    const isMobile = useIsMobile();
    const full = opensFullProducts(useSearchParams());
    return isMobile && !full ? <PhoneProductsPage /> : <ProductsPage />;
}
