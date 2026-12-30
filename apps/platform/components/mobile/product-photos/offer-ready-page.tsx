"use client";

import { Loader2, MapPin, RotateCcw } from "lucide-react";
import { useState } from "react";
import { ThumbImg } from "@scheniders/ui/thumb-img";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import type { OfferPictures } from "@/hooks/use-offer-photos";
import { toast } from "@/hooks/use-toast";
import { PhotoEditRefused } from "@/lib/product-photos/edit-calls";
import type { PhotoEditOffer, PhotoFix } from "@/lib/product-photos/edits";
import type { Scene } from "@/lib/product-photos/looks";
import { firstPrice, offerOf, type OfferSitting } from "@/lib/product-photos/offers";
import { priceOf } from "@/lib/product-photos/photo-sets";
import type { ShelfProduct } from "@/lib/product-photos/shelf";
import { cn, formatIQD } from "@/lib/utils";
import { CompareStage } from "./compare-stage";
import { JoinedPhotos } from "./joined-photos";
import { LightSweep } from "./light-sweep";
import { OfferAgainSheet } from "./offer-again-sheet";
import { OfferPrice } from "./offer-price";
import { PhotosHeader } from "./photos-header";
import { CHOSEN } from "./pick-tick";
import { SetFooter } from "./set-footer";
import { StudioFrame } from "./studio-frame";
import { WalletShort } from "./wallet-short";

const SECOND = "flex min-h-13 flex-1 items-center justify-center gap-2 rounded-2xl bg-[var(--card-bg)] px-3 text-[15px] font-bold leading-tight text-foreground active:bg-foreground/8 disabled:opacity-50";

interface OfferReadyPageProps {
    sitting: OfferSitting;
    /** Its products, each with the photo it was made of. */
    products: readonly ShelfProduct[];
    offers: OfferPictures;
    offer: PhotoEditOffer;
    /** It is in the store, or not wanted: nothing is left to do here. */
    onDone: () => void;
    onBack: () => void;
}

/** The picture of an offer: being made, then to be looked at closely and put on the offer in the store. */
export function OfferReadyPage({ sitting, products, offers, offer, onDone, onBack }: OfferReadyPageProps) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const { ready, photos, working, failure } = sitting;
    const [tapped, setTapped] = useState<{ id: string; over: string | undefined } | null>(null);
    const [sheet, setSheet] = useState<"fix" | "place" | null>(null);
    const [busy, setBusy] = useState<"start" | "keep" | "drop" | null>(null);
    const [short, setShort] = useState(false);
    const apart = products.reduce((sum, { price }) => sum + price, 0);
    const [price, setPrice] = useState(() => firstPrice(apart));

    // A tap counts until a newer one arrives.
    const latest = ready[0];
    const shown = (tapped?.over === latest?.id && ready.find(({ id }) => id === tapped?.id)) || latest;
    const onOffer = offerOf(offers.offers, sitting.productIds);
    const cost = priceOf([{ look: "auto", inSet: false }], offer);
    const priced = onOffer !== null || (price > 0 && price <= apart);

    const failed = (error: unknown, what: string) => {
        if (error instanceof PhotoEditRefused) {
            if (error.code === "wallet") setShort(true);
            else toast.error(t(`photos.pro.refused.${error.code}`));
            return;
        }
        console.error(`[product-photos] offer picture not ${what}`, error);
        toast.error(t("photos.pro.noAnswer"));
    };
    const again = async (how: { fix?: PhotoFix; place?: Scene }) => {
        setBusy("start");
        try {
            await offers.start({ setId: sitting.id, products: products.map(({ id }, i) => ({ productId: id, photoUrl: photos[i] })), ...how });
            setSheet(null);
        } catch (error) {
            failed(error, "started");
        } finally {
            setBusy(null);
        }
    };
    const keep = async (id: string) => {
        setBusy("keep");
        setShort(false);
        try {
            await offers.keep({ id, offerId: onOffer?.id ?? null, priceIqd: onOffer ? null : price });
            toast.success(t("photos.offer.live"), t("photos.offer.liveHow"));
            onDone();
        } catch (error) {
            failed(error, "used");
        } finally {
            setBusy(null);
        }
    };
    const drop = async () => {
        setBusy("drop");
        try {
            await offers.drop(sitting);
            onDone();
        } catch (error) {
            failed(error, "turned down");
        } finally {
            setBusy(null);
        }
    };

    const title = shown ? t("photos.offer.ready") : working ? t("photos.offer.making") : t("photos.offer.title");
    return (
        <div dir={dir} data-testid="offer-ready" className="mx-auto min-h-dvh max-w-xl space-y-4 px-4 pb-44 pt-3 md:min-h-0 md:max-w-[1200px] md:pb-6 md:pt-4">
            <PhotosHeader title={title} under={products.map(({ name }) => name).join(" + ")} onBack={onBack} />
            <StudioFrame
                picture={
                    shown ? (
                        <>
                            <div className="grid h-[min(calc(100vw-32px),540px)] place-items-center [container-type:size] lg:h-[min(calc(100dvh-240px),620px)]">
                                <CompareStage key={shown.id} pictures={[{ id: shown.id, url: shown.url, label: t("photos.offer.label"), isNew: false }]} shown={shown.id} entering={false} onEntered={() => {}} making={false}>
                                    <span aria-hidden className="pointer-events-none absolute bottom-3 end-3 flex gap-1.5">
                                        {photos.map((photo) => (
                                            <ThumbImg key={photo} src={photo} size={64} alt="" className="h-14 w-14 rounded-2xl object-cover ring-[3px] ring-white" />
                                        ))}
                                    </span>
                                </CompareStage>
                            </div>
                            <div className="flex items-center gap-2.5 overflow-x-auto py-1 scrollbar-hide">
                                {(ready.length > 1 || working) &&
                                    ready.map(({ id, url }, i) => (
                                        <button key={id} type="button" aria-pressed={id === shown.id} aria-label={t("photos.compare.newNumber", { number: ready.length - i })} onClick={() => setTapped({ id, over: latest?.id })} className={cn("m-1 block h-16 w-16 shrink-0 overflow-hidden rounded-2xl", id === shown.id && CHOSEN)}>
                                            <ThumbImg src={url} size={64} alt="" className="h-full w-full object-cover" />
                                        </button>
                                    ))}
                                {working && (
                                    <span role="status" className="relative flex h-16 shrink-0 items-center overflow-hidden rounded-2xl bg-foreground/8 px-4 text-sm font-bold text-foreground">
                                        {t("photos.compare.making")}
                                        <LightSweep />
                                    </span>
                                )}
                            </div>
                        </>
                    ) : (
                        <div className="py-10">
                            <JoinedPhotos photos={photos} making={working} large />
                        </div>
                    )
                }
            >
                {shown && <p className="text-center text-[15px] leading-relaxed text-[var(--foreground-muted)] lg:text-start">{t("photos.offer.check")}</p>}
                {!shown && working && (
                    <p role="status" className="text-center text-base leading-relaxed text-foreground lg:text-start">{t("photos.compare.leave")}</p>
                )}
                {failure && !working && (
                    <p role="alert" className="text-center text-base leading-relaxed text-foreground lg:text-start">{t(failure === "refused" ? "photos.offer.failedRefused" : ready.length > 0 ? "photos.compare.failedAgain" : "photos.compare.failed")}</p>
                )}
                {!working && (
                    <div className="flex gap-2.5">
                        <button type="button" disabled={busy !== null} onClick={() => (shown ? setSheet("fix") : void again({}))} className={SECOND}>
                            {busy === "start" ? <Loader2 className="h-4.5 w-4.5 animate-spin" aria-hidden /> : <RotateCcw className="h-4.5 w-4.5" aria-hidden />}
                            {t(shown ? "photos.fix.do" : "photos.compare.again")}
                        </button>
                        <button type="button" disabled={busy !== null} onClick={() => setSheet("place")} className={SECOND}>
                            <MapPin className="h-4.5 w-4.5" aria-hidden />
                            {t("photos.offer.place")}
                        </button>
                    </div>
                )}
                {shown && !onOffer && offers.mayCreate && <OfferPrice apart={apart} value={price} onChange={setPrice} />}
                {!working && (
                    <button type="button" disabled={busy !== null} onClick={() => void drop()} className="mx-auto flex h-11 items-center px-4 text-[15px] font-bold text-[var(--foreground-muted)] underline underline-offset-4 disabled:opacity-50">
                        {t("photos.offer.drop")}
                    </button>
                )}
                {shown && (onOffer || offers.mayCreate) && (
                    <SetFooter beside>
                        {short && <WalletShort />}
                        <button type="button" disabled={busy !== null || !priced} onClick={() => void keep(shown.id)} className="flex h-14 w-full items-center justify-center gap-2 rounded-2xl bg-[#d91f36] text-lg font-bold text-white disabled:opacity-60">
                            {busy === "keep" && <Loader2 className="h-5 w-5 animate-spin" aria-hidden />}
                            {t(onOffer ? "photos.offer.use" : "photos.offer.useNew")}
                        </button>
                        <p className="text-center text-sm leading-relaxed text-[var(--foreground-muted)]">
                            {cost.iqd > 0 && `${t("photos.compare.fee", { fee: formatIQD(cost.iqd) })} `}
                            {t("photos.offer.where")}
                        </p>
                    </SetFooter>
                )}
            </StudioFrame>
            {sheet && <OfferAgainSheet what={sheet} busy={busy === "start"} onMake={(how) => void again(how)} onClose={() => setSheet(null)} />}
        </div>
    );
}
