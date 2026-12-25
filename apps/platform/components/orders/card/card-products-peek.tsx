"use client";

import { ThumbImg } from "@scheniders/ui/thumb-img";
import { useLineAmount } from "@/hooks/use-line-amount";
import { useRef, useState, type ReactNode } from "react";
import { Package, StickyNote } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@scheniders/ui/popover";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { totalPieces } from "@/lib/orders/fold-lines";
import type { PhotoLine } from "@/lib/orders/line-photo";

interface PeekLine extends PhotoLine {
    name: string;
    variant_name?: string | null;
    quantity: number;
    note?: string;
    unit?: string;
    unit_step?: number;
}

/**
 * The «+N» on the one-line card (many-item board, idea 2): hovering or
 * clicking it opens every line of the order (photo, name, size, quantity), so
 * a big order can be read on the phone call without opening the order window.
 * Clicks stay here and never open the order.
 */
export function CardProductsPeek({ lines, photoOf, onPhotoFailed, hidden, offerMark }: {
    lines: PeekLine[];
    /** The same photo rule as the card's own: the order's, else the product's. */
    photoOf: (line: PhotoLine) => string | null;
    onPhotoFailed: (url: string) => void;
    hidden: number;
    offerMark?: ReactNode;
}) {
    const { t } = useLanguage();
    const amount = useLineAmount();
    const [open, setOpen] = useState(false);
    const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
    const dir = useTextDir();
    const keepOpen = () => {
        if (closeTimer.current) clearTimeout(closeTimer.current);
        setOpen(true);
    };
    const closeSoon = () => {
        if (closeTimer.current) clearTimeout(closeTimer.current);
        closeTimer.current = setTimeout(() => setOpen(false), 120);
    };
    return (
        <Popover open={open} onOpenChange={setOpen}>
            <PopoverTrigger asChild>
                <button
                    type="button"
                    data-testid="order-products-peek"
                    aria-label={t("manyItems.peek.open")}
                    onClick={(e) => e.stopPropagation()}
                    onDoubleClick={(e) => e.stopPropagation()}
                    onMouseEnter={keepOpen}
                    onMouseLeave={closeSoon}
                    className="mx-1 flex-shrink-0 rounded-md bg-white/80 px-1.5 py-0.5 text-xs font-bold text-amber-700 transition-colors hover:bg-white dark:bg-white/5 dark:text-amber-400 dark:hover:bg-[#3a3833]"
                >
                    +{hidden}
                    {offerMark}
                </button>
            </PopoverTrigger>
            <PopoverContent
                align="start"
                sideOffset={6}
                collisionPadding={16}
                onMouseEnter={keepOpen}
                onMouseLeave={closeSoon}
                onClick={(e) => e.stopPropagation()}
                onOpenAutoFocus={(e) => e.preventDefault()}
                className="z-[9999] w-[300px] max-w-[90vw] rounded-xl border-(--card-border) bg-[var(--card-bg)] p-0 shadow-xl"
            >
                <div className="flex items-center justify-between border-b border-(--card-border) px-3 py-2 text-xs font-bold">
                    <bdi dir={dir}>{t("manyItems.peek.title")}</bdi>
                    <span className="tabular-nums text-muted"><bdi dir={dir}>{t("manyItems.peek.pieces", { count: totalPieces(lines) })}</bdi></span>
                </div>
                <ul className="max-h-[320px] overflow-y-auto py-1" data-testid="order-products-peek-list">
                    {lines.map((line, idx) => {
                        const photo = photoOf(line);
                        return (
                            <li key={idx} className="flex items-center gap-2.5 px-3 py-1.5 text-sm">
                                {photo ? (
                                    <ThumbImg size={32} src={photo} alt="" onError={() => onPhotoFailed(photo)} className="h-8 w-8 flex-shrink-0 rounded-lg border border-(--card-border) object-cover" />
                                ) : (
                                    <span className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-lg border border-(--card-border) bg-(--background)">
                                        <Package className="h-4 w-4 text-muted" aria-hidden="true" />
                                    </span>
                                )}
                                <span className="min-w-0 flex-1">
                                    <span className="block truncate font-semibold" dir="auto">{line.name}</span>
                                    {line.note && (
                                        <span className="flex min-w-0 items-center gap-1 text-[11.5px] font-semibold text-amber-800 dark:text-amber-300" data-testid="peek-line-note">
                                            <StickyNote className="h-3 w-3 shrink-0" aria-hidden="true" />
                                            <span className="truncate" dir="auto">{line.note}</span>
                                        </span>
                                    )}
                                </span>
                                {line.variant_name?.trim() && (
                                    <span className="flex-shrink-0 rounded-full bg-(--background) px-2 text-xs font-semibold text-(--foreground-muted)" dir="auto">{line.variant_name.trim()}</span>
                                )}
                                <span className="flex-shrink-0 text-xs font-extrabold tabular-nums whitespace-nowrap">{amount.qty(line)}</span>
                            </li>
                        );
                    })}
                </ul>
            </PopoverContent>
        </Popover>
    );
}
