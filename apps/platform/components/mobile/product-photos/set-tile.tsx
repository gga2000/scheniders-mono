"use client";

import { Check, TriangleAlert } from "lucide-react";
import { ThumbImg } from "@scheniders/ui/thumb-img";
import { useLanguage } from "@/hooks/use-language";
import type { SetPhoto } from "@/lib/product-photos/photo-sets";
import { cn } from "@/lib/utils";
import { LightSweep } from "./light-sweep";

const BOX = "relative block aspect-square w-full overflow-hidden rounded-3xl bg-foreground/8";

interface SetTileProps {
    photo: SetPhoto;
    /** The merchant's photo it is made of. */
    original: string;
    ticked: boolean;
    busy: boolean;
    onTick: () => void;
    onView: () => void;
    onAgain: () => void;
}

/** One photo of a set: the picture opens large, its tick puts it among those to use. */
export function SetTile({ photo, original, ticked, busy, onTick, onView, onAgain }: SetTileProps) {
    const { t } = useLanguage();
    const name = photo.words ?? t(`photos.look.${photo.look}`);
    return (
        <div data-testid="set-tile" data-look={photo.look} data-state={photo.state} className="space-y-1.5">
            <div className="relative">
                {photo.url && (
                    <>
                        <button type="button" onClick={onView} aria-label={t("photos.set.open", { name })} className={cn(BOX, "animate-fade-in", ticked && "ring-[3px] ring-[#d91f36]")}>
                            <ThumbImg src={photo.url} size={220} alt="" className="h-full w-full object-cover" />
                        </button>
                        {/* As large as a thumb needs, around a smaller circle. */}
                        <button type="button" aria-pressed={ticked} aria-label={t("photos.set.tick", { name })} disabled={busy} onClick={onTick} className="absolute end-0 top-0 grid h-14 w-14 place-items-center">
                            <span className={cn("grid h-9 w-9 place-items-center rounded-full border-2 border-white shadow-[0_2px_8px_rgba(29,23,21,0.35)]", ticked ? "bg-[#d91f36] text-white" : "bg-[#1d1715]/35")}>
                                {ticked && <Check className="h-5 w-5 animate-pop-in" strokeWidth={3} aria-hidden />}
                            </span>
                        </button>
                    </>
                )}
                {photo.state === "working" && (
                    <span className={BOX}>
                        <ThumbImg src={original} size={220} alt="" className="h-full w-full object-cover opacity-40" />
                        <LightSweep />
                    </span>
                )}
                {photo.state === "failed" && (
                    <span className={cn(BOX, "flex flex-col items-center justify-center gap-3 px-3 text-center")}>
                        <span role="alert" className="flex items-center gap-1.5 text-sm font-medium text-foreground">
                            <TriangleAlert className="h-4 w-4 shrink-0 text-[#c9252f] dark:text-rose-400" aria-hidden />
                            {t("photos.set.failed")}
                        </span>
                        <button type="button" disabled={busy} onClick={onAgain} className="min-h-11 rounded-xl bg-foreground px-4 text-sm font-bold text-background disabled:opacity-60">
                            {t("photos.set.again")}
                        </button>
                    </span>
                )}
            </div>
            <p className={cn("truncate px-1 text-center text-sm text-foreground", ticked ? "font-bold" : "font-medium")}>{name}</p>
        </div>
    );
}
