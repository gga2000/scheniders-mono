"use client";

import Image from "next/image";
import type { ReactNode } from "react";
import { useAuth } from "@/components/auth/auth-provider";
import { useLanguage } from "@/hooks/use-language";
import type { PhotoEditOffer } from "@/lib/product-photos/edits";
import { FIRST_SHOP_LOOK, shopStyle } from "@/lib/product-photos/shop-look";
import { cn, formatIQD } from "@/lib/utils";
import { lookPicture } from "./look-picture";
import { PlacePicture } from "./place-picture";

/** Clean photos, or photos in the shop's own place. */
export type ManyWhat = "clean" | "look";

interface ManyLookProps {
    offer: PhotoEditOffer;
    value: ManyWhat;
    onChange: (value: ManyWhat) => void;
}

/** What all the picked products get, as a switch of two, each on an example with its price. */
export function ManyLook({ offer, value, onChange }: ManyLookProps) {
    const { t } = useLanguage();
    const { tenantId } = useAuth();
    const look = offer.shopLook ?? FIRST_SHOP_LOOK;
    const choice = (what: ManyWhat, fee: number, example: ReactNode) => {
        const on = value === what;
        return (
            <button type="button" role="radio" aria-checked={on} aria-label={t(`photos.many.${what}`)} onClick={() => onChange(what)} className={cn("flex min-w-0 items-center gap-2.5 rounded-2xl p-1.5 text-start", on && "bg-[var(--card-bg)] shadow-[0_1px_4px_rgba(29,23,21,0.12)]")}>
                <span className="block h-13 w-13 shrink-0 overflow-hidden rounded-[13px]">{example}</span>
                <span className="min-w-0">
                    <b className={cn("block text-[14.5px] leading-tight", on ? "text-foreground" : "text-[var(--foreground-muted)]")}>{t(`photos.many.${what}`)}</b>
                    {fee > 0 && <bdi className="block text-[13.5px] text-[var(--foreground-muted)]">{formatIQD(fee)}</bdi>}
                </span>
            </button>
        );
    };
    return (
        <div role="radiogroup" aria-label={t("photos.make.what")} className="grid grid-cols-2 gap-1.5 rounded-[20px] bg-foreground/8 p-1.5 md:w-[440px]">
            {choice("look", offer.lookFeeIqd, <PlacePicture place={look.place} words={look.words} style={shopStyle(tenantId ?? "", look.turn)} small className="rounded-none" />)}
            {choice("clean", offer.feeIqd, <Image src={lookPicture("clean")} alt="" width={120} height={120} unoptimized className="h-full w-full object-cover" />)}
        </div>
    );
}
