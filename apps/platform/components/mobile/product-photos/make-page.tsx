"use client";

import { ArrowLeft, ArrowRight, Check, Loader2, WandSparkles } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { useAuth } from "@/components/auth/auth-provider";
import { ThumbImg } from "@scheniders/ui/thumb-img";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { usePhotoBackground } from "@/hooks/use-photo-background";
import type { PhotoEdits } from "@/hooks/use-photo-edits";
import { useProductImagesQuery } from "@/hooks/use-product-images-query";
import { toast } from "@/hooks/use-toast";
import type { PhotoEditOffer } from "@/lib/product-photos/edits";
import { SET_LOOKS } from "@/lib/product-photos/looks";
import { checkPhotoAt } from "@/lib/product-photos/photo-check";
import { FIRST_SHOP_LOOK, shopStyle } from "@/lib/product-photos/shop-look";
import { priceOf } from "@/lib/product-photos/photo-sets";
import { cn, formatIQD } from "@/lib/utils";
import { BackgroundPicker } from "./background-picker";
import { MakeChoice, type ToMake } from "./make-choice";
import { FlawNote } from "./flaw-note";
import { PlacePicture } from "./place-picture";
import { ProCost } from "./pro-cost";
import { SetFooter } from "./set-footer";

interface MakePageProps {
    productId: string;
    name: string;
    /** The photo on the product now. */
    photo: string;
    edits: PhotoEdits;
    /** New photos not decided yet: they may take the free places first. */
    open: number;
    /** It was asked for a moment ago: the page stays until that is answered. */
    onStarting: (starting: boolean) => void;
    /** They are being made: nothing is left to do here. */
    onStarted: () => void;
    /** Choose the look of the shop, which the place in a set is in. */
    onLook: () => void;
    onBack: () => void;
}

/** Out of a product's photo: one clean photo or a set of four, on which background, and one button (Ali's pick, 25 Dec 2026). */
export function MakePage({ productId, name, photo, edits, open, onStarting, onStarted, onLook, onBack }: MakePageProps) {
    const { t, language } = useLanguage();
    const dir = useTextDir();
    const [what, setWhat] = useState<ToMake>("clean");
    const [background, setBackground] = usePhotoBackground(edits.offer.shopLook);
    const [side, setSide] = useState<string | null>(null);
    const [starting, setStarting] = useState(false);
    // The same sitting when the button is tapped again after a lost answer.
    const [setId] = useState(() => crypto.randomUUID());
    const { data: images } = useProductImagesQuery(productId);
    // Only the merchant's own can show the AI a side that is really there.
    const others = [...new Set(images?.map((image) => image.image_url))].filter((url) => url !== photo && !url.includes("/ai-"));
    const [Back, Forward] = language === "ar" ? [ArrowRight, ArrowLeft] : [ArrowLeft, ArrowRight];
    const { tenantId } = useAuth();
    const look = edits.offer.shopLook ?? FIRST_SHOP_LOOK;
    const { data: flaw } = useQuery({ queryKey: ["photo-flaw", photo], queryFn: () => checkPhotoAt(photo), staleTime: Infinity });

    const start = () =>
        what === "clean"
            ? edits.start([{ productId, photo }], background)
            : edits.startSet(SET_LOOKS.map((look) => ({ productId, photoUrl: photo, background, look, setId, inSet: true, ...(side && look !== "clean" ? { sideUrl: side } : {}) })));

    const make = async () => {
        setStarting(true);
        onStarting(true);
        try {
            const refusals = await start();
            const asked = what === "clean" ? 1 : SET_LOOKS.length;
            if (refusals.length > 0) toast.error(t("photos.pro.stayed", { count: refusals.length }), t(`photos.pro.refused.${refusals[0]}`));
            if (refusals.length < asked) {
                toast.success(t("photos.make.started"), t("photos.make.startedHow"));
                onStarted();
            }
        } catch (error) {
            console.error("[product-photos] photos not started", error);
            toast.error(t("photos.pro.notStarted"));
        } finally {
            setStarting(false);
            onStarting(false);
        }
    };

    return (
        <div dir={dir} data-testid="photo-make" className="mx-auto min-h-dvh max-w-xl space-y-5 px-4 pb-44 pt-3 md:min-h-0 md:pb-6">
            <header className="flex items-center gap-2">
                <button type="button" onClick={onBack} aria-label={t("photos.back")} className="-ms-2 grid h-12 w-12 shrink-0 place-items-center rounded-full text-foreground active:bg-foreground/5">
                    <Back className="h-6 w-6" aria-hidden />
                </button>
                <div className="min-w-0 flex-1">
                    <h1 className="text-2xl font-bold leading-tight text-foreground">{t("photos.pro.make")}</h1>
                    <p className="truncate text-sm text-[var(--foreground-muted)]">{name}</p>
                </div>
                <ThumbImg src={photo} size={64} alt="" className="h-16 w-16 shrink-0 rounded-2xl object-cover" />
            </header>

            {flaw && <FlawNote flaw={flaw} />}
            <MakeChoice offer={edits.offer} value={what} onChange={setWhat} />
            <BackgroundPicker value={background} onChange={setBackground} />
            {what === "set" && (
                <button type="button" onClick={onLook} className="flex w-full items-center gap-3 rounded-3xl bg-[var(--card-bg)] p-3 text-start active:bg-foreground/5">
                    <span className="block w-16 shrink-0">
                        <PlacePicture place={look.place} words={null} style={shopStyle(tenantId ?? "", look.turn)} small />
                    </span>
                    <span className="min-w-0 flex-1">
                        <b className="block text-base text-foreground">{t("photos.shopLook.title")}</b>
                        <span className="block truncate text-sm text-[var(--foreground-muted)]">{look.words ?? t(edits.offer.shopLook ? "photos.shopLook.change" : "photos.shopLook.choose")}</span>
                    </span>
                    <Forward className="h-5 w-5 shrink-0 text-[var(--foreground-muted)]" aria-hidden />
                </button>
            )}
            {what === "set" && images && others.length === 0 && <p className="px-1 text-sm leading-relaxed text-[var(--foreground-muted)]">{t("photos.set.sideNone")}</p>}
            {what === "set" && others.length > 0 && (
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

            <SetFooter>
                <button type="button" disabled={starting} onClick={() => void make()} className="flex h-14 w-full items-center justify-center gap-2 rounded-2xl bg-[#d91f36] text-lg font-bold text-white disabled:opacity-70">
                    {starting ? <Loader2 className="h-5 w-5 animate-spin" aria-hidden /> : <WandSparkles className="h-5 w-5" aria-hidden />}
                    {t(starting ? "photos.pro.starting" : what === "set" ? "photos.set.start" : "photos.pro.start.one")}
                </button>
                <p className="text-center text-sm leading-relaxed text-[var(--foreground-muted)]">
                    {what === "set" ? <SetCost offer={edits.offer} open={open} /> : <ProCost offer={edits.offer} open={open} />}
                </p>
            </SetFooter>
        </div>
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
