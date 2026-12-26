"use client";

import { X } from "lucide-react";
import { useLanguage } from "@/hooks/use-language";

/** A product photo opened large, so the piece can be checked against the shelf. */
export interface ZoomedImage {
    src: string;
    label: string;
}

/** The photo over everything; any press closes it. Render it inside the open window so it stays on top of it. */
export function PhotoZoom({ image, onClose }: { image: ZoomedImage | null; onClose: () => void }) {
    const { t } = useLanguage();
    if (!image) return null;
    return (
        <div
            role="dialog"
            aria-label={image.label}
            onClick={onClose}
            className="fixed inset-0 z-[60] flex cursor-zoom-out items-center justify-center bg-black/70 p-8"
            data-order-window-zoom=""
        >
            <figure className="flex max-h-full flex-col items-center gap-3">
                <img src={image.src} alt={image.label} className="max-h-[min(72dvh,640px)] max-w-[min(86vw,640px)] rounded-[22px] bg-white object-contain shadow-[0_30px_80px_-20px_rgba(0,0,0,0.6)]" />
                <figcaption className="text-sm font-bold text-white">{image.label}</figcaption>
            </figure>
            <button
                type="button"
                onClick={onClose}
                className="absolute right-6 top-6 flex h-10 w-10 items-center justify-center rounded-full bg-white/15 text-white transition-colors hover:bg-white/25"
                title={t("orderWindow.zoom.close")}
                aria-label={t("orderWindow.zoom.close")}
            >
                <X className="h-5 w-5" />
            </button>
        </div>
    );
}
