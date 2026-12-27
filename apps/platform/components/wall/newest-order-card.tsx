"use client";

import { Package } from "lucide-react";
import { ProductThumb } from "@/components/products/product-thumb";
import { useOrderPiece } from "@/hooks/use-order-piece";
import { useTextDir } from "@/hooks/use-language";

/** Who ordered last, from where, and what. The next one slides in over it. */
export function NewestOrderCard({ orderId, customer, place }: { orderId: string; customer: string; place: string | null }) {
    const dir = useTextDir();
    const piece = useOrderPiece(orderId).data;
    return (
        <div key={orderId} dir={dir} data-wall-newest={orderId} className="wall-newest flex w-full items-center gap-[1.4vw] rounded-[1.6vw] bg-[#1d1715]/20 p-[1.1vw] text-start max-md:gap-3 max-md:rounded-2xl max-md:p-3">
            <span className="relative grid size-[6.4vw] shrink-0 place-items-center overflow-hidden rounded-[1.1vw] bg-white/15 max-md:size-14 max-md:rounded-xl">
                {piece?.image_url ? <ProductThumb src={piece.image_url} alt="" sizes="(max-width: 768px) 56px, 7vw" /> : <Package className="size-1/2 text-white/80" aria-hidden="true" />}
            </span>
            <span className="min-w-0 flex-1">
                <span className="block truncate text-[2.3vw] font-bold leading-snug max-md:text-lg">{[customer, place].filter(Boolean).join("، ")}</span>
                {/* Its line is kept while it is read, so nothing moves when it comes. */}
                <bdi className="block truncate text-[1.6vw] leading-snug text-white/75 max-md:text-sm">{piece?.name ?? " "}</bdi>
            </span>
        </div>
    );
}
