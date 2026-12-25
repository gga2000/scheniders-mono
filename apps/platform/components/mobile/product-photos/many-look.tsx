"use client";

import { Check } from "lucide-react";
import type { ReactNode } from "react";
import { useAuth } from "@/components/auth/auth-provider";
import { useLanguage } from "@/hooks/use-language";
import type { PhotoEditOffer } from "@/lib/product-photos/edits";
import { FIRST_SHOP_LOOK, shopStyle } from "@/lib/product-photos/shop-look";
import { cn, formatIQD } from "@/lib/utils";
import { DISPLAY } from "./display-font";
import { ExampleReveal } from "./example-reveal";
import { PlacePicture } from "./place-picture";

/** Clean photos, or photos in the shop's own place. */
export type ManyWhat = "clean" | "look";

interface ManyLookProps {
    offer: PhotoEditOffer;
    value: ManyWhat;
    onChange: (value: ManyWhat) => void;
    /** Choose the shop's look first. */
    onLook: () => void;
}

/** What all the picked products get, each shown on an example with its price. */
export function ManyLook({ offer, value, onChange, onLook }: ManyLookProps) {
    const { t } = useLanguage();
    const { tenantId } = useAuth();
    const look = offer.shopLook ?? FIRST_SHOP_LOOK;
    const choice = (what: ManyWhat, fee: number, example: ReactNode) => {
        const on = value === what;
        return (
            <button type="button" role="radio" aria-checked={on} aria-label={t(`photos.many.${what}`)} onClick={() => onChange(what)} className={cn("relative flex flex-col gap-2.5 rounded-3xl bg-[var(--card-bg)] p-2.5 text-start", on && "ring-[3px] ring-[#d91f36]")}>
                {example}
                <span className="block space-y-0.5 px-1 pb-1">
                    <b className="block text-base leading-snug text-foreground">{t(`photos.many.${what}`)}</b>
                    <span className="block text-[13px] leading-snug text-[var(--foreground-muted)]">{t(`photos.many.${what}How`)}</span>
                    {fee > 0 && <bdi className={cn(DISPLAY, "block pt-1 text-xl text-foreground")}>{formatIQD(fee)}</bdi>}
                </span>
                {on && (
                    <span className="absolute end-4 top-4 grid h-7 w-7 place-items-center rounded-full bg-[#d91f36] text-white">
                        <Check className="h-4 w-4" strokeWidth={3} aria-hidden />
                    </span>
                )}
            </button>
        );
    };
    return (
        <section className="space-y-3 md:mx-auto md:max-w-xl">
            <div role="radiogroup" aria-label={t("photos.make.what")} className="grid grid-cols-2 gap-3">
                {choice("clean", offer.feeIqd, <ExampleReveal />)}
                {choice("look", offer.lookFeeIqd, <PlacePicture place={look.place} words={look.words} style={shopStyle(tenantId ?? "", look.turn)} />)}
            </div>
            {value === "look" && (
                <button type="button" onClick={onLook} className="h-12 w-full rounded-2xl border border-foreground/20 text-base font-bold text-foreground active:bg-foreground/5">
                    {t(offer.shopLook ? "photos.shopLook.change" : "photos.shopLook.choose")}
                </button>
            )}
        </section>
    );
}
