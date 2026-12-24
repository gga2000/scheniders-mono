import { ProductsPageSkeleton } from "@/components/products/products-page-skeleton";

export default function Loading() {
    return (
        <div className="min-h-screen bg-[var(--background)]">
            <ProductsPageSkeleton />
        </div>
    );
}
