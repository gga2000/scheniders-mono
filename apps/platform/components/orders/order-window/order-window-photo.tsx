"use client";

import { Package, ZoomIn } from "lucide-react";
import { ThumbImg } from "@scheniders/ui/thumb-img";
import { useLanguage } from "@/hooks/use-language";
import { cn } from "@/lib/utils";

/** The photo of one order line. It opens large: the way to tell two bottles apart before packing. */
export function OrderWindowPhoto({ src, label, dense, onZoom, onDead }: {
    src: string | null;
    label: string;
    /** The tight table of a many-line order. */
    dense: boolean;
    onZoom: (src: string) => void;
    /** The link leads nowhere. */
    onDead: (src: string) => void;
}) {
    const { t } = useLanguage();
    const box = dense ? "h-10 w-10 shrink-0 rounded-[10px]" : "h-14 w-14 shrink-0 rounded-[13px]";

    if (!src) {
        return (
            <div className={cn(box, "flex items-center justify-center bg-[var(--background)]")}>
                <Package className={dense ? "h-4 w-4 text-muted" : "h-6 w-6 text-muted"} />
            </div>
        );
    }
    return (
        <button
            type="button"
            onClick={() => onZoom(src)}
            className={cn(box, "group relative cursor-zoom-in")}
            title={t("orderWindow.items.zoom")}
            aria-label={`${t("orderWindow.items.zoom")}: ${label}`}
        >
            <ThumbImg size={56} loading="lazy" decoding="async" src={src} onError={() => onDead(src)} alt="" className={cn("h-full w-full object-cover", dense ? "rounded-[10px]" : "rounded-[13px]")} />
            <span aria-hidden="true" className="absolute -bottom-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full border border-[var(--card-border)] bg-[var(--card-bg)] text-muted transition-colors group-hover:text-foreground">
                <ZoomIn className="h-3 w-3" />
            </span>
        </button>
    );
}
