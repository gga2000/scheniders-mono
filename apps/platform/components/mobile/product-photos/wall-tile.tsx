"use client";

import { Camera, ImagePlus, RotateCcw } from "lucide-react";
import { ThumbImg } from "@scheniders/ui/thumb-img";
import { useLanguage } from "@/hooks/use-language";
import type { NextStep } from "@/lib/product-photos/next-steps";
import type { PhotoResult } from "@/lib/product-photos/results";
import type { ShelfProduct } from "@/lib/product-photos/shelf";
import { cn } from "@/lib/utils";
import { LightSweep } from "./light-sweep";
import { SoldBadge } from "./sold-badge";

interface WallTileProps {
    product: ShelfProduct;
    /** Null where professional photos are not offered: a tap adds photos to it. */
    step: NextStep | null;
    /** The photos come from the computer, not the camera. */
    files: boolean;
    onTap: () => void;
    /** How its new photo sells. */
    result: PhotoResult | null;
    onSold: () => void;
}

/** What is said on the photo itself. Nothing on a photo that only waits to be opened. */
const SAID = { choose: "bg-[#ffd29a] text-[#1d1715]", failed: "bg-[#1d1715] text-white", working: "bg-[#1d1715]/85 text-white" } as const satisfies Partial<Record<NextStep, string>>;
const isSaid = (step: NextStep | null): step is keyof typeof SAID => step !== null && step in SAID;

/** One product of the shop by its photo, as large as fits. A tap does the next thing for it. */
export function WallTile({ product, step, files, onTap, result, onSold }: WallTileProps) {
    const { t } = useLanguage();
    const Add = files ? ImagePlus : Camera;
    return (
        <li data-testid="next-row" data-step={step ?? undefined} className="relative">
            <button type="button" onClick={onTap} className="group block w-full text-start">
                <span className={cn("relative block aspect-square overflow-hidden rounded-[22px]", product.imageUrl ? "bg-foreground/8" : "border-2 border-dashed border-foreground/25")}>
                    {product.imageUrl ? (
                        <ThumbImg src={product.imageUrl} size={240} alt="" loading="lazy" className="h-full w-full object-cover" />
                    ) : (
                        <span className="flex h-full flex-col items-center justify-center gap-2 text-foreground">
                            <Add className="h-8 w-8" strokeWidth={1.75} aria-hidden />
                            <b className="text-[15px]">{t(files ? "photos.add.more" : "photos.shoot")}</b>
                        </span>
                    )}
                    {step === "working" && <LightSweep />}
                    {isSaid(step) && (
                        <b className={cn("absolute bottom-2 start-2 flex h-8 items-center gap-1.5 rounded-full px-3 text-[13.5px]", SAID[step])}>
                            {step === "failed" && <RotateCcw className="h-3.5 w-3.5" aria-hidden />}
                            {t(`photos.wall.${step}`)}
                        </b>
                    )}
                </span>
                <span className="mt-2 line-clamp-1 px-0.5 text-[15px] font-semibold leading-snug text-foreground group-hover:underline">{product.name}</span>
                {step === null && <span className="block px-0.5 text-[13px] tabular-nums text-[var(--foreground-muted)]">{t("photos.count", { count: product.photos })}</span>}
            </button>
            {result && !isSaid(step) && (
                // Over the photo, which is as high as the tile is wide.
                <span className="pointer-events-none absolute inset-x-0 top-0 block aspect-square [&>button]:pointer-events-auto">
                    <SoldBadge result={result} name={product.name} onOpen={onSold} />
                </span>
            )}
        </li>
    );
}
