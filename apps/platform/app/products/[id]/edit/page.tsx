"use client";

import { Suspense } from "react";
import { useParams, useRouter } from "next/navigation";
import { useEditedProduct } from "@/hooks/use-edited-product";
import { useLanguage } from "@/hooks/use-language";
import { RoleGuard } from "@/components/auth/role-guard";
import { PERMISSIONS } from "@/lib/permissions";
import { ProductEditorPage } from "@/components/products/editor/product-editor-page";
import { ProductEditorSkeleton as EditorSkeleton } from "@/components/products/editor/product-editor-skeleton";

export default function EditProductPage() {
    return (
        <Suspense fallback={<EditorSkeleton />}>
            <EditProductContent />
        </Suspense>
    );
}

function EditProductContent() {
    const router = useRouter();
    const { t } = useLanguage();
    const { state, product } = useEditedProduct(useParams().id as string);

    if (state === "loading") return <EditorSkeleton />;

    if (state === "failed") {
        return (
            <div className="bidi-text min-h-screen bg-[var(--background)] flex items-center justify-center">
                <div className="text-center">
                    <h2 className="text-xl font-bold text-foreground mb-2">{t("products.editor.loadFailed")}</h2>
                    <p className="text-muted mb-4">{t("products.editor.loadFailedHint")}</p>
                    <button
                        onClick={() => window.location.reload()}
                        className="px-6 py-3 bg-[var(--ink)] text-white rounded-xl font-medium hover:opacity-90 transition-all"
                    >
                        {t("products.editor.retry")}
                    </button>
                </div>
            </div>
        );
    }

    if (!product) {
        return (
            <div className="bidi-text min-h-screen bg-[var(--background)] flex items-center justify-center">
                <div className="text-center">
                    <h2 className="text-xl font-bold text-foreground mb-2">{t("products.editor.notFound")}</h2>
                    <p className="text-muted mb-4">{t("products.editor.notFoundHint")}</p>
                    <button
                        onClick={() => router.push("/products")}
                        className="px-6 py-3 bg-[var(--ink)] text-white rounded-xl font-medium hover:opacity-90 transition-all"
                    >
                        {t("products.editor.backToProducts")}
                    </button>
                </div>
            </div>
        );
    }

    // Clicking a product opens this page for everyone (the overview window is
    // gone); a member without products.edit reads it, nothing more.
    return (
        <RoleGuard requiredPermission={PERMISSIONS.EDIT_PRODUCTS} fallback={<ProductEditorPage product={product} mode="edit" readOnly />}>
            <ProductEditorPage product={product} mode="edit" />
        </RoleGuard>
    );
}
