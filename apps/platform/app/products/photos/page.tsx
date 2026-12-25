"use client";

import { Suspense } from "react";
import { PhotosSkeleton, ProductPhotosPage } from "@/components/mobile/product-photos/product-photos-page";

export default function Page() {
    return (
        <Suspense fallback={<PhotosSkeleton />}>
            <ProductPhotosPage />
        </Suspense>
    );
}
