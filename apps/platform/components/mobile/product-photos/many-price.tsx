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

/** The whole price before anything is made: the most it can come to, large, and what it is made of. */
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
        <div aria-live="polite" data-testid="many-price" className="flex items-center justify-between gap-3 px-1">
            <p className="min-w-0 text-[13px] leading-relaxed text-[var(--foreground-muted)]">
                {parts.map((part) => (
                    <span key={part} className="block font-medium text-foreground">{part}</span>
                ))}
                {t("photos.many.onlyUsed")}
            </p>
            <p className="shrink-0 text-end">
                <span className="block text-[13px] text-[var(--foreground-muted)]">{t("photos.many.most")}</span>
                <bdi className={cn(DISPLAY, "block text-[28px] leading-tight text-foreground")}>{formatIQD(price.iqd)}</bdi>
            </p>
        </div>
    );
}
