"use client";

import { TriangleAlert, WandSparkles, X } from "lucide-react";
import { useLanguage } from "@/hooks/use-language";
import type { PhotoFlaw } from "@/lib/product-photos/photo-check";
import type { ProWish } from "@/lib/product-photos/queue";
import { cn } from "@/lib/utils";
import { BlobImg } from "./blob-img";

export interface PreviewPhoto {
    id: string;
    blob: Blob;
    /** A professional one will be made of it. */
    pro?: ProWish;
    /** What the phone found wrong with it. */
    flaw?: PhotoFlaw | null;
}

function Preview({ photo, number, removeKey, onRemove }: { photo: PreviewPhoto; number: number; removeKey: string; onRemove: (id: string) => void }) {
    const { t } = useLanguage();
    return (
        <button
            type="button"
            onClick={() => onRemove(photo.id)}
            aria-label={t(removeKey, { number })}
            className="relative aspect-square w-full overflow-hidden rounded-2xl bg-foreground/10"
        >
            <BlobImg blob={photo.blob} className="h-full w-full object-cover" />
            {photo.pro && (
                <span className="absolute bottom-1 start-1 grid h-6 w-6 animate-pop-in place-items-center rounded-full bg-[#ffd29a] text-[#1d1715]">
                    <WandSparkles className="h-3.5 w-3.5" aria-hidden />
                </span>
            )}
            {photo.flaw && (
                <span className="absolute bottom-1 end-1 grid h-6 w-6 place-items-center rounded-full bg-[#1d1715] text-[#ffd29a]">
                    <TriangleAlert className="h-3.5 w-3.5" aria-hidden />
                </span>
            )}
            <span className="absolute end-1 top-1 grid h-6 w-6 place-items-center rounded-full bg-black/65 text-white">
                <X className="h-3.5 w-3.5" strokeWidth={3} aria-hidden />
            </span>
        </button>
    );
}

/** Photos not sent yet; a tap takes one out. */
export function PhotoPreviews({ photos, removeKey, onRemove, className }: { photos: readonly PreviewPhoto[]; removeKey: string; onRemove: (id: string) => void; className?: string }) {
    return (
        <ul className={cn("empty:hidden", className)}>
            {photos.map((photo, i) => (
                <li key={photo.id} className="shrink-0">
                    <Preview photo={photo} number={i + 1} removeKey={removeKey} onRemove={onRemove} />
                </li>
            ))}
        </ul>
    );
}
