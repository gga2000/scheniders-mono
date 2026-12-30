"use client";

import { ThumbImg } from "@scheniders/ui/thumb-img";
import { useLanguage } from "@/hooks/use-language";
import { offerPrice, type PhotoOffer } from "@/lib/product-photos/offers";
import type { ShelfProduct } from "@/lib/product-photos/shelf";
import { cn, formatIQD } from "@/lib/utils";
import { PickTick } from "./pick-tick";

interface OfferRowProps {
    offer: PhotoOffer;
    products: readonly ShelfProduct[];
    on: boolean;
    busy: boolean;
    onPick: () => void;
    /** Take its picture off. */
    onClear: () => void;
}

/** One offer the store has: its products, or the picture it shows now, and what they cost together. */
export function OfferRow({ offer, products, on, busy, onPick, onClear }: OfferRowProps) {
    const { t } = useLanguage();
    const pictures = offer.image_url ? [offer.image_url] : products.flatMap(({ imageUrl }) => imageUrl ?? []);
    return (
        <li data-testid="offer-row" className={cn("rounded-[22px] bg-[var(--card-bg)]", on && "ring-[2.5px] ring-foreground")}>
            <button type="button" aria-pressed={on} onClick={onPick} className="flex w-full items-center gap-3 p-2.5 text-start">
                <span className="flex h-16 shrink-0 gap-[3px] overflow-hidden rounded-2xl">
                    {pictures.map((url) => (
                        <ThumbImg key={url} src={url} size={64} alt="" className={cn("h-16 object-cover", pictures.length === 3 ? "w-11" : pictures.length === 2 ? "w-14" : "w-16")} />
                    ))}
                </span>
                <span className="min-w-0 flex-1">
                    <b className="line-clamp-2 text-[15.5px] leading-snug text-foreground">{products.map(({ name }) => name).join(" + ")}</b>
                    <span className="block text-sm text-[var(--foreground-muted)]">
                        {t("photos.offer.together")} <bdi>{formatIQD(offerPrice(offer, products).together)}</bdi>
                    </span>
                </span>
                <PickTick on={on} className="shrink-0" />
            </button>
            {offer.image_url && (
                <p className="flex min-h-11 items-center justify-between gap-3 border-t border-foreground/10 px-4 text-sm">
                    <span className="text-[var(--foreground-muted)]">{t("photos.offer.has")}</span>
                    <button type="button" disabled={busy} onClick={onClear} className="h-11 font-bold text-foreground underline underline-offset-4 disabled:opacity-50">{t("photos.offer.clear")}</button>
                </p>
            )}
        </li>
    );
}
