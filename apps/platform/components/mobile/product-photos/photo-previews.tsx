"use client";

import { X } from "lucide-react";
import { useEffect, useMemo } from "react";
import { useLanguage } from "@/hooks/use-language";
import { cn } from "@/lib/utils";

export interface PreviewPhoto {
    id: string;
    blob: Blob;
}

function Preview({ photo, number, removeKey, onRemove }: { photo: PreviewPhoto; number: number; removeKey: string; onRemove: (id: string) => void }) {
    const { t } = useLanguage();
    const src = useMemo(() => URL.createObjectURL(photo.blob), [photo.blob]);
    useEffect(() => () => URL.revokeObjectURL(src), [src]);
    return (
        <button
            type="button"
            onClick={() => onRemove(photo.id)}
            aria-label={t(removeKey, { number })}
            className="relative aspect-square w-full overflow-hidden rounded-2xl bg-foreground/10"
        >
            {/* eslint-disable-next-line @next/next/no-img-element -- a picture still in the phone's memory; there is nothing to resize it from */}
            <img src={src} alt="" className="h-full w-full object-cover" />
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
