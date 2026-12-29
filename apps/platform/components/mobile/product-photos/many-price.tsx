"use client";

import { useLanguage } from "@/hooks/use-language";
import type { PhotoEditOffer } from "@/lib/product-photos/edits";
import { priceOfAll } from "@/lib/product-photos/photo-sets";
import { cn, formatIQD } from "@/lib/utils";
import { DISPLAY } from "./display-font";

interface ManyPriceProps {
    offer: PhotoEditOffer;
    /** How many photos are picked, each of another product. */
    count: number;
    clean: boolean;
    /** Photos made before that still wait for a choice: they may take the free places first. */
    open: number;
}

/** The whole price before anything is made: what it is made of, and the most it can come to, large. */
export function ManyPrice({ offer, count, clean, open }: ManyPriceProps) {
    const { t } = useLanguage();
    const fee = clean ? offer.feeIqd : offer.lookFeeIqd;
    if (fee === 0) return <p className="text-center text-sm text-[var(--foreground-muted)]">{t("photos.pro.cost.none")}</p>;
    const look = clean ? "clean" : "auto";
    const price = priceOfAll(Array.from({ length: count }, () => ({ photos: [{ look, inSet: false }] })), { ...offer, freeLeft: Math.max(0, offer.freeLeft - open) });
    const paid = price.iqd / fee;
    const parts = [
        ...(price.free > 0 ? [t("photos.many.free", { count: price.free })] : []),
        ...(price.pack > 0 ? [t("photos.many.pack", { count: price.pack })] : []),
        ...(paid > 0 ? [t("photos.many.paid", { count: paid, fee: formatIQD(fee) })] : []),
    ];
    return (
        <div aria-live="polite" data-testid="many-price" className="flex items-end justify-between gap-3">
            <p className="min-w-0 text-sm leading-snug text-[var(--foreground-muted)]">
                <span className="block font-medium text-foreground">{parts.join(t("photos.many.and"))}</span>
                {t("photos.many.onlyUsed")}
            </p>
            {count > 0 && (
                <p className="flex shrink-0 items-baseline gap-1.5">
                    <span className="text-sm text-[var(--foreground-muted)]">{t("photos.many.upTo")}</span>
                    <bdi className={cn(DISPLAY, "text-[26px] leading-none text-foreground")}>{formatIQD(price.iqd)}</bdi>
                </p>
            )}
        </div>
    );
}
