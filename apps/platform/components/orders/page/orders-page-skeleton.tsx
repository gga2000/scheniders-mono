import { usePaintFirstText } from "@/hooks/use-first-text";
import { OrderRowsSkeleton, SKELETON_BLOCK, SKELETON_LINE } from "./order-rows-skeleton";

/**
 * The orders page's shape while the first load runs (board O3): the summary
 * chips, the toolbar, the search and status card, then card outlines, in the
 * places the real page puts them. It used to be an empty canvas for seconds.
 * The card outlines hold the first orders as soon as they are read.
 */
export function OrdersPageSkeleton() {
    usePaintFirstText();
    const block = SKELETON_BLOCK;
    return (
        <div className="min-h-screen p-4 md:p-6 lg:p-8" aria-busy="true">
            <div className="space-y-4 md:space-y-6">
                <div className="flex flex-wrap gap-3">
                    {[0, 1, 2, 3].map(i => (
                        <div key={i} className={`${block} h-12 w-36 rounded-full`} />
                    ))}
                </div>
                <div className={`${block} h-[84px] rounded-3xl`} />
                <div className={`${block} space-y-5 rounded-3xl p-6`}>
                    <div className={`${SKELETON_LINE} h-[50px] rounded-2xl`} />
                    <div className="flex gap-2 overflow-hidden">
                        {[0, 1, 2, 3, 4].map(i => (
                            <div key={i} className={`${SKELETON_LINE} h-10 w-32 shrink-0 rounded-full`} />
                        ))}
                    </div>
                </div>
                <OrderRowsSkeleton variant="cards" firstOrders />
            </div>
        </div>
    );
}
