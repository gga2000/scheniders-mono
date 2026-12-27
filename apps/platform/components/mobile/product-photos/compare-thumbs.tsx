"use client";

import { Loader2 } from "lucide-react";
import { ThumbImg } from "@scheniders/ui/thumb-img";
import { useLanguage } from "@/hooks/use-language";
import { cn } from "@/lib/utils";
import type { StagePicture } from "./compare-stage";
import { LightSweep } from "./light-sweep";
import { CHOSEN } from "./pick-tick";

const SIZE = 68;
const BOX = "relative grid aspect-square place-items-center overflow-hidden rounded-2xl bg-foreground/8 text-foreground";

interface CompareThumbsProps {
    pictures: readonly StagePicture[];
    /** Null while the one being made is on show. */
    shown: string | null;
    /** One more is on its way. */
    making: boolean;
    disabled: boolean;
    onShow: (id: string | null) => void;
}

/** The pictures of one photo side by side: a tap puts one on the stage. */
export function CompareThumbs({ pictures, shown, making, disabled, onShow }: CompareThumbsProps) {
    const { t } = useLanguage();
    return (
        <div style={{ gridAutoColumns: `minmax(0, ${SIZE}px)` }} className="grid grid-flow-col justify-center gap-4 pt-1.5">
            {pictures.map(({ id, url, label }) => {
                const on = id === shown;
                return (
                    <button key={id} type="button" aria-pressed={on} disabled={disabled} onClick={() => onShow(id)} className="space-y-1 text-center">
                        <span className={cn(BOX, on && CHOSEN)}>
                            <ThumbImg src={url} size={SIZE} alt="" className="h-full w-full object-cover" />
                        </span>
                        <span className={cn("block whitespace-nowrap text-[13px]", on ? "font-bold text-foreground" : "font-medium text-[var(--foreground-muted)]")}>{label}</span>
                    </button>
                );
            })}
            {making && (
                <button type="button" aria-pressed={shown === null} aria-label={t("photos.compare.making")} disabled={disabled} onClick={() => onShow(null)} className="self-start">
                    <span className={cn(BOX, shown === null && CHOSEN)}>
                        <LightSweep />
                        <Loader2 className="h-5 w-5 animate-spin" aria-hidden />
                    </span>
                </button>
            )}
        </div>
    );
}
