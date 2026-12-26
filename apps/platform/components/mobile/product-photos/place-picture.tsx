"use client";

import Image from "next/image";
import type { ReactNode } from "react";
import { useLanguage } from "@/hooks/use-language";
import type { ShopLook, ShopStyle } from "@/lib/product-photos/shop-look";
import { cn } from "@/lib/utils";
import { DISPLAY } from "./display-font";
import { lookPicture } from "./look-picture";

interface PlacePictureProps extends Pick<ShopLook, "place" | "words"> {
    /** Fermi's own style for the shop, shown where the place is left to it. */
    style: ShopStyle;
    small?: boolean;
    className?: string;
    children?: ReactNode;
}

/** The place of a shop's look on one made-up bottle. The merchant's own words are shown as words: there is no picture of them yet. */
export function PlacePicture({ place, words, style, small = false, className, children }: PlacePictureProps) {
    const { t } = useLanguage();
    if (place === "words") {
        return (
            <span className={cn("relative flex aspect-square w-full items-center justify-center overflow-hidden rounded-2xl bg-[#1d1715] p-3 text-center text-white", className)}>
                <bdi className={cn(DISPLAY, "line-clamp-4 leading-snug", small ? "text-[13px]" : "text-2xl")}>{words || t("photos.shopLook.empty")}</bdi>
                {children}
            </span>
        );
    }
    const picture = place === "auto" ? `/assets/looks/style-${style.tone}.webp` : lookPicture(place);
    return (
        <span className={cn("relative block aspect-square w-full overflow-hidden rounded-2xl", className)}>
            <Image key={picture} src={picture} alt="" width={480} height={480} unoptimized className="h-full w-full animate-fade-in object-cover" />
            {children}
        </span>
    );
}
