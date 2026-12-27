"use client";

import { Suspense } from "react";
import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";
import { AccessDenied } from "@/components/auth/access-denied";
import { RoleGuard } from "@/components/auth/role-guard";
import { PhoneProductPage } from "@/components/mobile/products/editor/phone-product-page";
import { PhoneProductOutline } from "@/components/mobile/products/editor/product-outline";
import { ProductEditorSkeleton } from "@/components/products/editor/product-editor-skeleton";
import { useIsMobile } from "@/hooks/use-mobile";
import { PERMISSIONS } from "@/lib/permissions";

// The computer's page, for a phone turned sideways (lib/phone-route.ts).
const NewProductPage = dynamic(() => import("@/app/products/new/page"), { loading: () => <ProductEditorSkeleton /> });

/** /products/new on a phone. */
export default function PhoneNewProductRoute() {
    return (
        <Suspense fallback={<PhoneProductOutline />}>
            <Entry />
        </Suspense>
    );
}

function Entry() {
    const isMobile = useIsMobile();
    const supply = useSearchParams().get("supply") === "1";
    if (!isMobile) return <NewProductPage />;
    return (
        <RoleGuard requiredPermission={PERMISSIONS.EDIT_PRODUCTS} fallback={<AccessDenied />}>
            <PhoneProductPage product={null} mode="create" defaultIsSupply={supply} />
        </RoleGuard>
    );
}
