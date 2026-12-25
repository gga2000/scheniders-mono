"use client";

import { Check, Loader2, WandSparkles } from "lucide-react";
import Image from "next/image";
import { useState } from "react";
import { ThumbImg } from "@scheniders/ui/thumb-img";
import { useLanguage } from "@/hooks/use-language";
import { usePhotoBackground } from "@/hooks/use-photo-background";
import type { PhotoEdits } from "@/hooks/use-photo-edits";
import { useProductImagesQuery } from "@/hooks/use-product-images-query";
import { toast } from "@/hooks/use-toast";
import type { PhotoEditOffer } from "@/lib/product-photos/edits";
import { SET_LOOKS } from "@/lib/product-photos/looks";
import { priceOf } from "@/lib/product-photos/photo-sets";
import { cn, formatIQD } from "@/lib/utils";
import { BackgroundPicker } from "./background-picker";
import { lookPicture } from "./look-picture";
import { SetFooter } from "./set-footer";

interface SetStartProps {
    productId: string;
    /** The photo on the product now. */
    photo: string;
    edits: PhotoEdits;
    open: number;
}

/** Before a set is made: the photo it comes from, what comes out of it, the background, and one button. */
export function SetStart({ productId, photo, edits, open }: SetStartProps) {
    const { t } = useLanguage();
    const [background, setBackground] = usePhotoBackground();
    const [side, setSide] = useState<string | null>(null);
    const [starting, setStarting] = useState(false);
    // The same sitting when the button is tapped again after a lost answer.
    const [setId] = useState(() => crypto.randomUUID());
    const { data: images } = useProductImagesQuery(productId);
    // Only the merchant's own can show the AI a side that is really there.
    const others = [...new Set(images?.map((image) => image.image_url))].filter((url) => url !== photo && !url.includes("/ai-"));

    const make = async () => {
        setStarting(true);
        try {
            const refusals = await edits.startSet(SET_LOOKS.map((look) => ({ productId, photoUrl: photo, background, look, setId, inSet: true, ...(side && look !== "clean" ? { sideUrl: side } : {}) })));
            if (refusals.length > 0) toast.error(t("photos.pro.stayed", { count: refusals.length }), t(`photos.pro.refused.${refusals[0]}`));
        } catch (error) {
            console.error("[product-photos] set not started", error);
            toast.error(t("photos.pro.notStarted"));
        } finally {
            setStarting(false);
        }
    };

    return (
        <>
            <section className="space-y-3 rounded-[28px] bg-[var(--card-bg)] p-4">
                <div className="flex items-center gap-4">
                    <ThumbImg src={photo} size={96} alt="" className="h-24 w-24 shrink-0 rounded-2xl object-cover" />
                    <p className="min-w-0 space-y-0.5">
                        <span className="block text-base text-[var(--foreground-muted)]">{t("photos.set.from")}</span>
                        <b className="block text-xl leading-snug text-foreground">{t("photos.set.gets")}</b>
                    </p>
                </div>
                <ul className="grid grid-cols-4 gap-2">
                    {SET_LOOKS.map((look) => (
                        <li key={look} className="space-y-1 text-center">
                            <Image src={lookPicture(look)} alt="" width={160} height={160} unoptimized className="aspect-square w-full rounded-2xl object-cover" />
                            <span className="block text-[13px] font-medium leading-tight text-foreground">{t(`photos.look.${look}`)}</span>
                        </li>
                    ))}
                </ul>
                <p className="text-center text-[13px] text-[var(--foreground-muted)]">{t("photos.set.example")}</p>
            </section>

            {images && others.length === 0 && <p className="px-1 text-sm leading-relaxed text-[var(--foreground-muted)]">{t("photos.set.sideNone")}</p>}
            {others.length > 0 && (
                <section className="space-y-3 rounded-[28px] bg-[#ffd29a] p-4 text-[#1d1715]">
                    <p>
                        <b className="block text-base">{t("photos.set.side")}</b>
                        <span className="block text-sm leading-relaxed">{t("photos.set.sideIntro")}</span>
                    </p>
                    <div className="-mx-4 flex gap-2.5 overflow-x-auto px-4 py-1 scrollbar-hide">
                        {others.map((url, place) => {
                            const on = url === side;
                            return (
                                <button key={url} type="button" aria-pressed={on} aria-label={t("photos.set.sidePick", { number: place + 1 })} onClick={() => setSide(on ? null : url)} className={cn("relative h-20 w-20 shrink-0 overflow-hidden rounded-2xl", on && "ring-[3px] ring-[#d91f36]")}>
                                    <ThumbImg src={url} size={80} alt="" className="h-full w-full object-cover" />
                                    {on && (
                                        <span className="absolute end-1.5 top-1.5 grid h-6 w-6 place-items-center rounded-full bg-[#d91f36] text-white">
                                            <Check className="h-3.5 w-3.5" strokeWidth={3} aria-hidden />
                                        </span>
                                    )}
                                </button>
                            );
                        })}
                    </div>
                </section>
            )}
            <BackgroundPicker value={background} onChange={setBackground} />

            <SetFooter>
                <button type="button" disabled={starting} onClick={() => void make()} className="flex h-14 w-full items-center justify-center gap-2 rounded-2xl bg-[#d91f36] text-lg font-bold text-white disabled:opacity-70">
                    {starting ? <Loader2 className="h-5 w-5 animate-spin" aria-hidden /> : <WandSparkles className="h-5 w-5" aria-hidden />}
                    {t(starting ? "photos.pro.starting" : "photos.set.start")}
                </button>
                <p className="text-center text-sm leading-relaxed text-[var(--foreground-muted)]">
                    <SetCost offer={edits.offer} open={open} />
                </p>
            </SetFooter>
        </>
    );
}

/** What all four come to, in one line. Photos that already wait for a choice may take the free places first. */
function SetCost({ offer, open }: { offer: PhotoEditOffer; open: number }) {
    const { t } = useLanguage();
    if (offer.feeIqd === 0 && offer.lookFeeIqd === 0) return t("photos.pro.cost.none");
    const freeLeft = Math.max(0, offer.freeLeft - open);
    const price = priceOf(SET_LOOKS.map((look) => ({ look, inSet: true })), { ...offer, freeLeft });
    const takes = price.free + price.pack;
    if (price.iqd === 0) return t(price.pack > 0 ? "photos.set.costPack" : "photos.set.costFree", { count: takes, left: freeLeft + offer.packLeft });
    const most = formatIQD(price.iqd);
    return takes > 0 ? t("photos.set.costRest", { count: takes, most }) : t("photos.set.cost", { most });
}
