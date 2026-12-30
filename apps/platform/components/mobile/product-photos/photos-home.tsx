"use client";

import { Images, Loader2, ScanBarcode } from "lucide-react";
import { useMemo, useRef } from "react";
import { QuietLink } from "@/components/layout/quiet-link";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { usePhotosInUse, type PhotoEdits } from "@/hooks/use-photo-edits";
import { useProductSalesQuery } from "@/hooks/use-product-sales-query";
import { nextSteps, toChoose, type ToChoose } from "@/lib/product-photos/next-steps";
import type { PhotoQueue, WaitingPhoto } from "@/lib/product-photos/queue";
import type { OfferSitting } from "@/lib/product-photos/offers";
import type { PhotoResult } from "@/lib/product-photos/results";
import type { SeasonNow } from "@/lib/product-photos/seasons";
import type { ShelfProduct } from "@/lib/product-photos/shelf";
import { BalanceChip } from "./balance-chip";
import { DropTile } from "./drop-tile";
import { GoldLine } from "./gold-line";
import { PhoneInvite } from "./phone-invite";
import { PhotoTools } from "./photo-tools";
import { PhotoWall, type WallProduct } from "./photo-wall";
import { PhotosHeader } from "./photos-header";
import { ProStayed } from "./pro-stayed";
import { ReadyCard } from "./ready-card";
import { SoldNews } from "./sold-news";
import { WaitingLine } from "./waiting-line";

interface PhotosHomeProps {
    products: readonly ShelfProduct[];
    queue: PhotoQueue;
    waiting: readonly WaitingPhoto[];
    /** Null where professional photos are not offered. */
    edits: PhotoEdits | null;
    onWalk: () => void;
    onShoot: (product: ShelfProduct) => void;
    /** Photos already on the device, for this product when it was chosen first. */
    onFiles: (files: File[], productId?: string) => void;
    /** On a computer the photos on it come first, and the phone is offered for taking new ones. */
    computer: boolean;
    /** Photos are being dragged over the page. */
    over: boolean;
    /** Whether they are offered is not known yet. */
    editsLoading: boolean;
    /** Make many at one go. */
    onMany: () => void;
    /** The season to offer photos for. */
    season: SeasonNow | null;
    onSeason: () => void;
    /** Choose the look of the shop. */
    onLook: () => void;
    onMake: (product: ShelfProduct) => void;
    /** A product's new photos, finished or not. */
    onOpen: (product: ShelfProduct) => void;
    /** Choose from everything that is finished, this one first. */
    onChoose: (first: ToChoose) => void;
    /** Pictures of offers, being made or waiting for a choice. */
    sittings: readonly OfferSitting[];
    /** One of them, or a new one. Null where they are not offered. */
    onOffer: ((sitting?: string) => void) | null;
    /** How the new photos sell. */
    results: readonly PhotoResult[];
    onSold: (productId: string) => void;
}

/** The shop by its photos: what is ready to choose, the tools for many at once, and every product to open (Ali's pick "your photos first", 26 Dec 2026). */
export function PhotosHome({ products, queue, waiting, edits, onWalk, onShoot, onFiles, computer, over, editsLoading, onMany, season, onSeason, onLook, onMake, onOpen, onChoose, sittings, onOffer, results, onSold }: PhotosHomeProps) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const picker = useRef<HTMLInputElement>(null);
    const pickFor = useRef<string | undefined>(undefined);
    const left = products.filter((p) => p.photos === 0).length;
    const onTheirWay = waiting.filter((photo) => !photo.pro?.landed);
    const asking = waiting.filter((photo) => photo.pro?.landed && !photo.pro.refused).length;

    const { photos: inUse, loading: inUseLoading } = usePhotosInUse(edits !== null);
    const { sales, loaded: salesLoaded, unavailable: noSales } = useProductSalesQuery(edits !== null);
    /** Nothing jumps under his finger: the list waits for all that it is ordered by. */
    const ordering = editsLoading || (edits !== null && (inUseLoading || !(salesLoaded || noSales)));
    const wall = useMemo<WallProduct[]>(() => {
        if (!edits) return products.map((product) => ({ product, step: null, pro: false, result: null }));
        const pro = new Set(inUse.map((row) => row.product_id));
        const sold = new Map<string, PhotoResult>();
        // The latest first: a photo put on since says nothing yet, but it is the one on the product.
        for (const result of results) if (!sold.has(result.product_id)) sold.set(result.product_id, result);
        return nextSteps(products, edits, inUse, (id) => sales.get(id)?.timesSold ?? 0).map(({ product, step }) => ({ product, step, pro: pro.has(product.id), result: sold.get(product.id) ?? null }));
    }, [products, edits, inUse, sales, results]);
    const line = useMemo(() => (edits ? toChoose(edits) : []), [edits]);
    const making = asking + (edits ? edits.groups.filter((group) => group.working).length + edits.sets.reduce((sum, set) => sum + set.working, 0) : 0);

    const names = useMemo(() => new Map(products.map(({ id, name }) => [id, name])), [products]);
    const offerReady = sittings.find(({ state }) => state === "ready");
    const offerMaking = sittings.find(({ working }) => working);

    const canMake = products.some((product) => product.imageUrl);

    /** A product on a computer: its photos are picked first, then it is already chosen. */
    const choose = (productId?: string) => {
        pickFor.current = productId;
        picker.current?.click();
    };

    const addTo = computer ? ({ id }: ShelfProduct) => choose(id) : onShoot;
    const tap = ({ product, step }: WallProduct) => {
        if (step === null || step === "shoot") addTo(product);
        else if (step === "make" || step === "done") onMake(product);
        else onOpen(product);
    };
    const input = (
        <input
            ref={picker}
            type="file"
            accept="image/*"
            multiple
            hidden
            onChange={(e) => {
                onFiles(Array.from(e.currentTarget.files ?? []), pickFor.current);
                e.currentTarget.value = "";
            }}
        />
    );

    return (
        <div dir={dir} data-testid="photos-home" className="mx-auto min-h-dvh max-w-xl space-y-5 px-4 pb-32 pt-3 md:min-h-0 md:max-w-[1480px] md:pb-10 md:pt-4">
            <PhotosHeader title={t("photos.title")} under={left > 0 && t("photos.progress", { done: products.length - left, total: products.length })}>
                {edits && canMake && <BalanceChip edits={edits} />}
                {computer && products.length > 0 && <PhoneInvite onCamera={onWalk} />}
            </PhotosHeader>
            {products.length === 0 ? (
                <div className="space-y-4 rounded-3xl bg-[var(--card-bg)] p-6 text-center">
                    <p className="text-base leading-relaxed text-foreground">{t("photos.noProducts")}</p>
                    <QuietLink href="/products/new" className="inline-flex h-12 items-center rounded-2xl bg-foreground px-6 text-base font-bold text-background">{t("photos.addProduct")}</QuietLink>
                </div>
            ) : (
                <>
                    <ReadyCard line={line} working={making} onChoose={() => onChoose(line[0])} />
                    {onOffer && offerReady && <GoldLine testId="offer-ready-line" pictures={[{ key: offerReady.ready[0].id, url: offerReady.ready[0].url }]} text={t("photos.offer.isReady")} action={t("photos.next.start")} onOpen={() => onOffer(offerReady.id)} />}
                    {onOffer && !offerReady && offerMaking && (
                        <button type="button" onClick={() => onOffer(offerMaking.id)} className="flex h-11 items-center gap-2 px-1 text-sm font-medium text-[var(--foreground-muted)]">
                            <Loader2 className="h-4 w-4 shrink-0 animate-spin" aria-hidden />
                            {t("photos.offer.making")}
                        </button>
                    )}
                    {!ordering && <SoldNews results={results} names={names} onOpen={onSold} />}
                    <WaitingLine queue={queue} waiting={onTheirWay} />
                    <ProStayed queue={queue} waiting={waiting} />
                    {ordering ? (
                        <WallSkeleton />
                    ) : (
                        <>
                            {edits && canMake && <PhotoTools products={products} look={edits.offer.shopLook} season={season} inSeason={inUse.filter((row) => row.season_ends === season?.ends).length} onSeason={onSeason} onMany={onMany} onLook={onLook} onOffer={onOffer && (() => onOffer())} />}
                            <PhotoWall wall={wall} offered={edits !== null} computer={computer} onTap={tap} onSold={onSold}>
                                {computer && <DropTile over={over} onChoose={() => choose()} />}
                            </PhotoWall>
                        </>
                    )}
                    {!computer && (
                        <div className="fixed inset-x-0 bottom-0 z-10 mb-0 px-4 pb-[max(20px,env(safe-area-inset-bottom))]">
                            <div className="mx-auto flex max-w-xl gap-2.5">
                                <button type="button" onClick={onWalk} className="flex h-15 min-w-0 flex-1 items-center justify-center gap-2.5 rounded-[20px] bg-primary px-3 text-[17px] font-bold text-primary-foreground shadow-[0_8px_24px_rgba(29,23,21,0.28)] active:scale-[0.99]">
                                    <ScanBarcode className="h-6 w-6" aria-hidden />
                                    {t("photos.startWalk")}
                                </button>
                                <button type="button" onClick={() => choose()} aria-label={t("photos.fromGallery")} className="grid h-15 w-15 shrink-0 place-items-center rounded-[20px] bg-[var(--card-bg)] text-foreground shadow-[0_8px_24px_rgba(29,23,21,0.2)] active:scale-[0.98]">
                                    <Images className="h-6 w-6" aria-hidden />
                                </button>
                            </div>
                        </div>
                    )}
                    {input}
                </>
            )}
        </div>
    );
}

/** Where the photos are going to be. */
export function WallSkeleton() {
    return (
        <div aria-hidden className="grid grid-cols-2 gap-x-3 gap-y-4 md:grid-cols-[repeat(auto-fill,minmax(180px,1fr))] md:gap-4">
            {Array.from({ length: 8 }, (_, i) => <div key={i} className="aspect-square animate-pulse rounded-[22px] bg-foreground/8" />)}
        </div>
    );
}
