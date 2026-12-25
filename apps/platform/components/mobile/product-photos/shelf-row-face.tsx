"use client";

import { ImageOff } from "lucide-react";
import type { ReactNode } from "react";
import { ThumbImg } from "@scheniders/ui/thumb-img";
import { useLanguage } from "@/hooks/use-language";
import type { ShelfProduct } from "@/lib/product-photos/shelf";
import { cn } from "@/lib/utils";

/** A product in a list of the photo page: its photo, its name, and how many photos it has or what is said instead. */
export function ShelfRowFace({ product, children }: { product: ShelfProduct; children?: ReactNode }) {
    const { t } = useLanguage();
    return (
        <>
            <span className="grid h-13 w-13 shrink-0 place-items-center overflow-hidden rounded-2xl bg-[var(--background)] text-[var(--foreground-muted)]">
                {product.imageUrl ? <ThumbImg src={product.imageUrl} size={52} alt="" className="h-full w-full object-cover" /> : <ImageOff className="h-5 w-5" aria-hidden />}
            </span>
            <span className="min-w-0 flex-1">
                <span className="line-clamp-2 text-base font-semibold leading-snug text-foreground">{product.name}</span>
                <span className={cn("mt-0.5 block text-sm tabular-nums", product.photos === 0 ? "font-semibold text-[#c9252f] dark:text-rose-400" : "text-[var(--foreground-muted)]")}>
                    {children ?? t("photos.count", { count: product.photos })}
                </span>
            </span>
        </>
    );
}
