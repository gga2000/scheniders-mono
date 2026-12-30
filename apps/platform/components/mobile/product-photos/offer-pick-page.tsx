"use client";

import { Loader2, WandSparkles } from "lucide-react";
import { useMemo, useState } from "react";
import { ThumbImg } from "@scheniders/ui/thumb-img";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import type { OfferPictures } from "@/hooks/use-offer-photos";
import type { PhotoEdits } from "@/hooks/use-photo-edits";
import { toast } from "@/hooks/use-toast";
import { PhotoEditRefused } from "@/lib/product-photos/edit-calls";
import { OFFER_MAX, OFFER_MIN, offerOf, offerProducts, sellsTogether, type PhotoOffer } from "@/lib/product-photos/offers";
import { priceOf } from "@/lib/product-photos/photo-sets";
import { shelfMatcher, type ShelfProduct } from "@/lib/product-photos/shelf";
import { cn, formatCount, formatIQD } from "@/lib/utils";
import { BalanceChip } from "./balance-chip";
import { JoinedPhotos } from "./joined-photos";
import { OfferRow } from "./offer-row";
import { PhotosHeader } from "./photos-header";
import { PickTick } from "./pick-tick";
import { SetFooter } from "./set-footer";
import { ShelfSearch } from "./shelf-search";

/** Products drawn at first, and with every "show more". */
const PAGE = 60;
/** Fewer than this are found without a search. */
const SEARCH_FROM = 12;

interface OfferPickPageProps {
    products: readonly ShelfProduct[];
    offers: OfferPictures;
    edits: PhotoEdits;
    /** New photos not decided yet: they may take the free places first. */
    open: number;
    /** It is being made: its page, by its sitting. */
    onStarted: (sitting: string) => void;
    onBack: () => void;
}

/** Which products stand together in the picture: those of an offer the store has, or two or three picked here (Ali's yes, 30 Dec 2026). */
export function OfferPickPage({ products, offers, edits, open, onStarted, onBack }: OfferPickPageProps) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const shelf = useMemo(() => new Map(products.map((product) => [product.id, product])), [products]);
    /** The store's offers whose products can be bought together, and all have a photo. */
    const rows = useMemo(
        () =>
            offers.offers.flatMap((offer) => {
                const its = offerProducts(offer.product_ids, shelf);
                return its?.every(({ imageUrl }) => imageUrl) ? [{ offer, its }] : [];
            }),
        [offers.offers, shelf],
    );
    const [picked, setPicked] = useState<readonly string[]>(() => rows.find(({ offer }) => !offer.image_url)?.offer.product_ids ?? []);
    const [query, setQuery] = useState("");
    const [drawn, setDrawn] = useState(PAGE);
    const [starting, setStarting] = useState(false);
    const [clearing, setClearing] = useState(false);
    const [setId] = useState(() => crypto.randomUUID());

    const toPick = useMemo(() => products.filter((product) => product.imageUrl && sellsTogether(product)), [products]);
    const found = useMemo(() => toPick.filter(shelfMatcher(query)), [toPick, query]);
    const chosen = picked.flatMap((id) => shelf.get(id) ?? []);
    const enough = chosen.length >= OFFER_MIN;
    const onOffer = offerOf(offers.offers, picked);
    const { offer } = edits;
    const price = priceOf([{ look: "auto", inSet: false }], { ...offer, freeLeft: Math.max(0, offer.freeLeft - open) });

    const toggle = (id: string) => {
        if (picked.includes(id)) setPicked(picked.filter((one) => one !== id));
        else if (picked.length < OFFER_MAX) setPicked([...picked, id]);
        else toast({ title: t("photos.offer.most") });
    };
    const start = async () => {
        setStarting(true);
        try {
            await offers.start({ setId, products: chosen.map(({ id, imageUrl }) => ({ productId: id, photoUrl: imageUrl ?? "" })) });
            onStarted(setId);
        } catch (error) {
            if (error instanceof PhotoEditRefused) {
                toast.error(t(`photos.pro.refused.${error.code}`));
            } else {
                console.error("[product-photos] offer picture not started", error);
                toast.error(t("photos.pro.notStarted"));
            }
        } finally {
            setStarting(false);
        }
    };
    const clear = async (one: PhotoOffer) => {
        setClearing(true);
        try {
            await offers.clear(one);
        } catch (error) {
            console.error("[product-photos] offer picture not taken off", error);
            toast.error(t("photos.pro.noAnswer"));
        } finally {
            setClearing(false);
        }
    };

    return (
        <div dir={dir} data-testid="offer-pick" className={cn("mx-auto min-h-dvh max-w-xl space-y-6 px-4 pt-3 md:min-h-0 md:max-w-[1100px] md:pb-6 md:pt-4", enough ? "pb-72" : "pb-28")}>
            <PhotosHeader title={t("photos.offer.title")} under={t("photos.offer.how")} onBack={onBack}>
                <BalanceChip edits={edits} />
            </PhotosHeader>
            {rows.length > 0 && (
                <section className="space-y-2.5">
                    <h2 className="text-base font-bold text-foreground">{t("photos.offer.yours")}</h2>
                    <ul className="grid gap-2.5 md:grid-cols-2">
                        {rows.map(({ offer: one, its }) => (
                            <OfferRow key={one.id} offer={one} products={its} on={onOffer?.id === one.id} busy={clearing} onPick={() => setPicked(onOffer?.id === one.id ? [] : one.product_ids)} onClear={() => void clear(one)} />
                        ))}
                    </ul>
                </section>
            )}
            {offers.mayCreate && (
                <section className="space-y-3">
                    <h2 className="text-base font-bold text-foreground">{t(rows.length > 0 ? "photos.offer.orPick" : "photos.offer.pick")}</h2>
                    {toPick.length < OFFER_MIN ? (
                        <p className="text-base leading-relaxed text-[var(--foreground-muted)]">{t("photos.offer.needTwo")}</p>
                    ) : (
                        <>
                            {toPick.length > SEARCH_FROM && <ShelfSearch query={query} onChange={setQuery} />}
                            {found.length === 0 && <p className="py-6 text-center text-base text-[var(--foreground-muted)]">{t("photos.noMatch")}</p>}
                            <ul className="grid grid-cols-3 gap-x-2.5 gap-y-3.5 empty:hidden md:grid-cols-[repeat(auto-fill,minmax(140px,1fr))]">
                                {found.slice(0, drawn).map((product) => {
                                    const on = picked.includes(product.id);
                                    return (
                                        <li key={product.id}>
                                            <button type="button" aria-pressed={on} onClick={() => toggle(product.id)} className="block w-full text-start">
                                                <span className={cn("relative block aspect-square overflow-hidden rounded-[18px] bg-foreground/8", on && "ring-[2.5px] ring-foreground")}>
                                                    <ThumbImg src={product.imageUrl ?? ""} size={160} alt="" loading="lazy" className="h-full w-full object-cover" />
                                                    <PickTick on={on} className="absolute start-2 top-2" />
                                                </span>
                                                <b className="mt-1.5 line-clamp-1 text-sm text-foreground">{product.name}</b>
                                                <bdi className="block text-[13px] text-[var(--foreground-muted)]">{formatIQD(product.price)}</bdi>
                                            </button>
                                        </li>
                                    );
                                })}
                            </ul>
                            {found.length > drawn && (
                                <button type="button" onClick={() => setDrawn(drawn + PAGE)} className="h-12 w-full rounded-2xl bg-[var(--card-bg)] text-base font-bold text-foreground">{t("photos.pro.more")}</button>
                            )}
                        </>
                    )}
                </section>
            )}
            {enough && (
                <SetFooter>
                    <JoinedPhotos photos={chosen.flatMap(({ imageUrl }) => imageUrl ?? [])} />
                    <button type="button" disabled={starting} onClick={() => void start()} className="flex h-14 w-full items-center justify-center gap-2.5 rounded-2xl bg-[#d91f36] text-lg font-bold text-white disabled:opacity-70">
                        {starting ? <Loader2 className="h-5 w-5 animate-spin" aria-hidden /> : <WandSparkles className="h-5 w-5" aria-hidden />}
                        {t(starting ? "photos.pro.starting" : "photos.offer.make")}
                        {!starting && price.iqd > 0 && <bdi className="rounded-full bg-white/20 px-2.5 py-0.5 text-sm tabular-nums">{formatCount(price.iqd)}</bdi>}
                    </button>
                    <p className="text-center text-sm text-[var(--foreground-muted)]">{t(offer.lookFeeIqd === 0 ? "photos.pro.cost.none" : price.iqd > 0 ? "photos.offer.onlyUsed" : price.free > 0 ? "photos.studio.fromFree" : "photos.studio.fromPack")}</p>
                </SetFooter>
            )}
        </div>
    );
}
