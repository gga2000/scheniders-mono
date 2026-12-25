"use client";

import { Check, WandSparkles } from "lucide-react";
import { ThumbImg } from "@scheniders/ui/thumb-img";
import { useLanguage } from "@/hooks/use-language";
import type { PhotoTile } from "@/lib/product-photos/edit-groups";
import { BACKGROUND_COLOR, type PhotoBackground } from "@/lib/product-photos/edits";
import { cn } from "@/lib/utils";
import { LightSweep } from "./light-sweep";

interface ProTileProps {
    tile: PhotoTile;
    picked: boolean;
    /** What a picked photo is going to stand on: it shows around it already. Null for a place. */
    background: PhotoBackground | null;
    /** Picks it. Where a new one is on its way or waits for a choice, opens that. */
    onTap: () => void;
}

/** One product photo to choose. */
export function ProTile({ tile: { product, photo, state, from }, picked, background, onTap }: ProTileProps) {
    const { t } = useLanguage();
    return (
        <button type="button" onClick={onTap} aria-pressed={state ? undefined : picked} className="flex w-full flex-1 flex-col gap-1.5">
            <span
                style={picked && background ? { backgroundColor: BACKGROUND_COLOR[background] } : undefined}
                className={cn("relative block aspect-square overflow-hidden rounded-2xl bg-foreground/8", picked && "ring-[3px] ring-[#d91f36]")}
            >
                <ThumbImg
                    src={photo}
                    size={120}
                    alt=""
                    loading="lazy"
                    style={{ transition: "scale var(--motion-base) var(--motion-ease-out)" }}
                    className={cn("h-full w-full object-cover", picked && "scale-[0.8] rounded-2xl")}
                />
                {picked && (
                    <span className="absolute end-1.5 top-1.5 grid h-7 w-7 animate-pop-in place-items-center rounded-full bg-[#d91f36] text-white">
                        <Check className="h-4 w-4" strokeWidth={3} aria-hidden />
                    </span>
                )}
                {from && !picked && !state && (
                    <span className="absolute end-1.5 top-1.5 grid h-7 w-7 place-items-center rounded-full bg-[#ffd29a] text-[#1d1715]">
                        <WandSparkles className="h-4 w-4" aria-hidden />
                    </span>
                )}
                {state === "working" && <LightSweep />}
                {state && (
                    <span className={cn("absolute inset-x-0 bottom-0 py-1 text-center text-[13px] font-bold", state === "ready" ? "bg-[#ffd29a] text-[#1d1715]" : "bg-[#1d1715]/80 text-white")}>
                        {t(state === "ready" ? "photos.pro.choose" : "photos.pro.making")}
                    </span>
                )}
            </span>
            <span className="line-clamp-2 px-0.5 text-start text-sm font-medium leading-snug text-foreground">{product.name}</span>
        </button>
    );
}
