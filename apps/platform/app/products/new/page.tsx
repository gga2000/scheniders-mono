"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { RoleGuard } from "@/components/auth/role-guard";
import { AccessDenied } from "@/components/auth/access-denied";
import { PERMISSIONS } from "@/lib/permissions";
import { ProductEditorPage } from "@/components/products/editor/product-editor-page";
import { ProductEditorSkeleton as EditorSkeleton } from "@/components/products/editor/product-editor-skeleton";

export default function NewProductPage() {
    return (
        <Suspense fallback={<EditorSkeleton />}>
            <NewProductEditor />
        </Suspense>
    );
}

/** `?supply=1` comes from the Supplies tab's Add button. */
function NewProductEditor() {
    const searchParams = useSearchParams();
    return (
        <RoleGuard requiredPermission={PERMISSIONS.EDIT_PRODUCTS} fallback={<AccessDenied />}>
            <ProductEditorPage product={null} mode="create" defaultIsSupply={searchParams.get("supply") === "1"} />
        </RoleGuard>
    );
}
