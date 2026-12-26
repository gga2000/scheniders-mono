"use client";

import { Suspense } from "react";
import { CloudAlert, PackageX } from "lucide-react";
import dynamic from "next/dynamic";
import { useParams, useRouter } from "next/navigation";
import { RoleGuard } from "@/components/auth/role-guard";
import { PhoneProductPage } from "@/components/mobile/products/editor/phone-product-page";
import { PhoneProductOutline } from "@/components/mobile/products/editor/product-outline";
import { PhoneEmpty } from "@/components/mobile/shell/phone-empty";
import { ProductEditorSkeleton } from "@/components/products/editor/product-editor-skeleton";
import { useEditedProduct } from "@/hooks/use-edited-product";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { useIsMobile } from "@/hooks/use-mobile";
import { PERMISSIONS } from "@/lib/permissions";

// The computer's page, for a phone turned sideways (lib/phone-route.ts).
const EditProductPage = dynamic(() => import("@/app/products/[id]/edit/page"), { loading: () => <ProductEditorSkeleton /> });

/** /products/<id>/edit on a phone. */
export default function PhoneEditProductRoute() {
    return (
        <Suspense fallback={<PhoneProductOutline />}>
            <Entry />
        </Suspense>
    );
}

function Entry() {
    return useIsMobile() ? <PhoneEdit /> : <EditProductPage />;
}

function PhoneEdit() {
    const { t } = useLanguage();
    const dir = useTextDir();
    const router = useRouter();
    const { state, product } = useEditedProduct(useParams().id as string);
    if (state === "loading") return <PhoneProductOutline />;
    if (state === "ready") {
        return (
            // Someone who may not change products reads the page, nothing more.
            <RoleGuard requiredPermission={PERMISSIONS.EDIT_PRODUCTS} fallback={<PhoneProductPage product={product} mode="edit" readOnly />}>
                <PhoneProductPage product={product} mode="edit" />
            </RoleGuard>
        );
    }
    const failed = state === "failed";
    return (
        <div dir={dir} className="grid min-h-dvh place-content-center px-4">
            <PhoneEmpty
                alert={failed}
                name={failed ? "failed" : "missing"}
                icon={failed ? CloudAlert : PackageX}
                title={t(failed ? "products.editor.loadFailed" : "products.editor.notFound")}
                text={t(failed ? "products.editor.loadFailedHint" : "products.editor.notFoundHint")}
                action={failed ? { label: t("phone.home.retry"), onClick: () => window.location.reload() } : { label: t("products.editor.backToProducts"), onClick: () => router.push("/products") }}
            />
        </div>
    );
}
