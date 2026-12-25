import { Skeleton } from "@scheniders/ui/skeletons";

/** The products page while it loads: same header, toolbar and card grid, so nothing jumps. */
export function ProductsPageSkeleton() {
    return (
        <div className="space-y-6 p-6 md:p-8" aria-hidden>
            <div className="flex flex-wrap items-center justify-between gap-6">
                <div className="space-y-3">
                    <Skeleton className="h-10 w-48 rounded-xl" />
                    <div className="flex flex-wrap gap-2">
                        {Array.from({ length: 4 }, (_, i) => (
                            <Skeleton key={i} className="h-10 w-36 rounded-full" />
                        ))}
                    </div>
                </div>
                <div className="flex gap-3">
                    <Skeleton className="h-11 w-28 rounded-xl" />
                    <Skeleton className="h-11 w-36 rounded-xl" />
                </div>
            </div>
            <Skeleton className="h-16 w-full rounded-2xl" />
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
                {Array.from({ length: 8 }, (_, i) => (
                    <div key={i} className="overflow-hidden rounded-[20px] bg-[var(--card-bg)] shadow-[var(--card-shadow)]">
                        <Skeleton className="aspect-square w-full rounded-none" />
                        <div className="space-y-3 p-3">
                            <Skeleton className="h-4 w-3/4" />
                            <Skeleton className="h-5 w-1/2" />
                            <Skeleton className="h-10 w-full rounded-lg" />
                        </div>
                    </div>
                ))}
            </div>
        </div>
    );
}
