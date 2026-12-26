"use client";

import { WandSparkles } from "lucide-react";
import { ThumbImg } from "@scheniders/ui/thumb-img";
import { useLanguage } from "@/hooks/use-language";
import type { PhotoTile } from "@/lib/product-photos/edit-groups";
import { BACKGROUND_COLOR, type PhotoBackground } from "@/lib/product-photos/edits";
import { cn } from "@/lib/utils";
import { LightSweep } from "./light-sweep";
import { PickTick } from "./pick-tick";

interface ProTileProps {
    tile: PhotoTile;
    picked: boolean;
    /** What a picked photo is going to stand on: it shows around it already. Null for a place. */
    background: PhotoBackground | null;
    /** Picks it. Where a new one is on its way or waits for a choice, opens that. */
    onTap: () => void;
}

/** One product photo to choose. Its name is said, not written: the merchant knows it by its photo. */
export function ProTile({ tile: { product, photo, state, from }, picked, background, onTap }: ProTileProps) {
    const { t } = useLanguage();
    const said = state && t(state === "ready" ? "photos.pro.choose" : "photos.pro.making");
    return (
        <button type="button" onClick={onTap} aria-pressed={state ? undefined : picked} aria-label={said ? `${product.name}، ${said}` : product.name} title={product.name} style={picked && background ? { backgroundColor: BACKGROUND_COLOR[background] } : undefined} className="relative block aspect-square w-full overflow-hidden rounded-[18px] bg-foreground/8">
            <ThumbImg
                src={photo}
                size={200}
                alt=""
                loading="lazy"
                style={{ transition: "scale var(--motion-base) var(--motion-ease-out), opacity var(--motion-base) var(--motion-ease-out)" }}
                className={cn("h-full w-full object-cover", picked && background && "scale-[0.82] rounded-2xl", !picked && !state && "opacity-50")}
            />
            {!state && <PickTick on={picked} className="absolute end-2 top-2" />}
            {from && !state && (
                <span className="absolute bottom-2 start-2 grid h-7 w-7 place-items-center rounded-full bg-white text-[#1d1715]">
                    <WandSparkles className="h-4 w-4" aria-hidden />
                </span>
            )}
            {state === "working" && <LightSweep />}
            {said && <b className={cn("absolute inset-x-1.5 bottom-1.5 rounded-full py-1 text-center text-[12.5px]", state === "ready" ? "bg-[#ffd29a] text-[#1d1715]" : "bg-[#1d1715]/85 text-white")}>{said}</b>}
        </button>
    );
}
