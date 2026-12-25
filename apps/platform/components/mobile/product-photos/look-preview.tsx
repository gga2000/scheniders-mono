"use client";

import Image from "next/image";
import { useLanguage } from "@/hooks/use-language";
import { BACKGROUND_COLOR } from "@/lib/product-photos/edits";
import type { ShopLook, ShopStyle } from "@/lib/product-photos/shop-look";
import { cn } from "@/lib/utils";
import { PlacePicture } from "./place-picture";

const LABEL = "absolute bottom-2 start-2 rounded-full bg-[#1d1715] px-2.5 py-0.5 text-[13px] font-bold text-white";

interface LookPreviewProps {
    look: ShopLook;
    /** Fermi's own style for this shop, shown where the place is left to it. */
    style: ShopStyle;
    /** On a card that names it beside the pictures already. */
    small?: boolean;
}

/** A shop's look on one made-up bottle: its plain background, and its place. */
export function LookPreview({ look: { background, place, words }, style, small = false }: LookPreviewProps) {
    const { t } = useLanguage();
    return (
        <div data-testid="look-preview" className="grid grid-cols-2 gap-2.5">
            <span style={{ backgroundColor: BACKGROUND_COLOR[background] }} className="relative block aspect-square overflow-hidden rounded-2xl border border-black/5 transition-colors duration-300">
                <span aria-hidden className="absolute inset-x-[24%] bottom-[11%] h-[7%] rounded-[50%] bg-[#1d1715]/30 blur-md" />
                <Image src="/assets/looks/bottle.webp" alt="" width={234} height={480} unoptimized className="absolute inset-x-0 bottom-[14%] mx-auto h-[70%] w-auto" />
                {!small && <span className={LABEL}>{t("photos.look.clean")}</span>}
            </span>
            <PlacePicture place={place} words={words} style={style} small={small}>
                {!small && <span className={cn(LABEL, place === "words" && "bg-white text-[#1d1715]")}>{t(place === "words" ? "photos.shopLook.yours" : place === "auto" ? "photos.shopLook.place" : `photos.look.${place}`)}</span>}
            </PlacePicture>
        </div>
    );
}
