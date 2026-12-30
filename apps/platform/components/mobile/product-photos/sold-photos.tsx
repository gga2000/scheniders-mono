"use client";

import { ThumbImg } from "@scheniders/ui/thumb-img";
import { useLanguage } from "@/hooks/use-language";
import type { PhotoCount, PhotoResult } from "@/lib/product-photos/results";
import { cn, formatCount } from "@/lib/utils";

interface SoldPhotosProps {
    result: PhotoResult;
    /** What each sold. Left out where it is said elsewhere. */
    sides?: { old: PhotoCount; new: PhotoCount };
    /** Close together as two halves of one picture: visitors see the one or the other. */
    halves?: boolean;
}

/** The photo from before and the one that took its place, side by side. */
export function SoldPhotos({ result, sides, halves = false }: SoldPhotosProps) {
    const { t } = useLanguage();
    return (
        <ul className={cn("grid grid-cols-2", halves ? "gap-1 overflow-hidden rounded-[28px]" : "gap-3")}>
            {([["new", result.new_url], ["old", result.old_url]] as const).map(([side, url]) => (
                <li key={side} data-side={side}>
                    <span className={cn("relative block overflow-hidden bg-foreground/8", halves ? "aspect-[1/1.8] sm:aspect-square" : "aspect-square rounded-[22px]")}>
                        <ThumbImg src={url} size={480} alt="" className="h-full w-full object-cover" />
                        <b className={cn("absolute bottom-2.5 start-2.5 flex h-8 items-center rounded-full px-3.5 text-[14px]", side === "new" ? "bg-white text-[#1d1715]" : "bg-[#1d1715] text-white")}>
                            {t(side === "new" ? "photos.compare.new" : "photos.sold.old")}
                        </b>
                    </span>
                    {sides && (
                        <span className="mt-2 block text-center text-[15px] tabular-nums text-foreground">
                            {t("photos.sold.orders", { count: sides[side].bought })} {t("photos.sold.of", { count: formatCount(sides[side].seen) })}
                        </span>
                    )}
                </li>
            ))}
        </ul>
    );
}
