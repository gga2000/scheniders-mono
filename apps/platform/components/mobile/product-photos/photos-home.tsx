"use client";

import { ArrowLeft, ArrowRight, Images, ScanBarcode } from "lucide-react";
import { useMemo, useRef, type ReactNode } from "react";
import { QuietLink } from "@/components/layout/quiet-link";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { usePhotosInUse, type PhotoEdits } from "@/hooks/use-photo-edits";
import { useProductSalesQuery } from "@/hooks/use-product-sales-query";
import { nextSteps, toChoose, type ToChoose } from "@/lib/product-photos/next-steps";
import type { PhotoQueue, WaitingPhoto } from "@/lib/product-photos/queue";
import type { SeasonNow } from "@/lib/product-photos/seasons";
import type { ShelfProduct } from "@/lib/product-photos/shelf";
import { cn } from "@/lib/utils";
import { DISPLAY } from "./display-font";
import { ExampleCard } from "./example-card";
import { NextList } from "./next-list";
import { PackCard } from "./pack-card";
import { PhoneInvite } from "./phone-invite";
import { PhotoDrop } from "./photo-drop";
import { ProStayed } from "./pro-stayed";
import { ReadyCard } from "./ready-card";
import { SeasonCard } from "./season-card";
import { SetFooter } from "./set-footer";
import { ShopLookCard } from "./shop-look-card";
import { ShelfList } from "./shelf-list";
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
}

/** What is left to shoot, and the two ways to do it: walk the shelf, or use photos already on the device. */
export function PhotosHome({ products, queue, waiting, edits, onWalk, onShoot, onFiles, computer, over, editsLoading, onMany, season, onSeason, onLook, onMake, onOpen, onChoose }: PhotosHomeProps) {
    const { t } = useLanguage();
    const picker = useRef<HTMLInputElement>(null);
    const pickFor = useRef<string | undefined>(undefined);
    const left = products.filter((p) => p.photos === 0).length;
    const done = products.length - left;
    const onTheirWay = waiting.filter((photo) => !photo.pro?.landed);
    const asking = waiting.filter((photo) => photo.pro?.landed && !photo.pro.refused).length;

    const { photos: inUse, loading: inUseLoading } = usePhotosInUse(edits !== null);
    const { sales, loaded: salesLoaded, unavailable: noSales } = useProductSalesQuery(edits !== null);
    /** Nothing jumps under his finger: the list waits for all that it is ordered by. */
    const ordering = editsLoading || (edits !== null && (inUseLoading || !(salesLoaded || noSales)));
    const rows = useMemo(() => (edits ? nextSteps(products, edits, inUse, (id) => sales.get(id)?.timesSold ?? 0) : []), [products, edits, inUse, sales]);
    const line = useMemo(() => (edits ? toChoose(edits) : []), [edits]);
    const making = asking + (edits ? edits.groups.filter((group) => group.working).length + edits.sets.reduce((sum, set) => sum + set.working, 0) : 0);

    const canMake = products.some((product) => product.imageUrl);

    /** A product's row on a computer: its photos are picked first, then it is already chosen. */
    const choose = (productId?: string) => {
        pickFor.current = productId;
        picker.current?.click();
    };

    const progress = (
        <section className="rounded-[28px] bg-[#d91f36] p-5 text-white">
            {left > 0 ? (
                <p className="flex items-end gap-3">
                    <span className={cn(DISPLAY, "text-[72px] leading-[0.85] tabular-nums")}>{left}</span>
                    <span className={cn(DISPLAY, "pb-0.5 text-2xl font-bold leading-tight")}>{t("photos.left", { count: left })}</span>
                </p>
            ) : (
                <p className={cn(DISPLAY, "text-[32px] leading-tight")}>{t("photos.allDone")}</p>
            )}
            <div className="mt-5 h-2.5 overflow-hidden rounded-full bg-[#1d1715]/35" aria-hidden>
                <div className="h-full rounded-full bg-white transition-[width] duration-500" style={{ width: `${(done / products.length) * 100}%` }} />
            </div>
            <p className="mt-2.5 text-base font-medium tabular-nums">{t("photos.progress", { done, total: products.length })}</p>
        </section>
    );
    const sending = (
        <>
            <WaitingLine queue={queue} waiting={onTheirWay} />
            <ProStayed queue={queue} waiting={waiting} />
        </>
    );
    const ready = <ReadyCard line={line} working={making} onChoose={() => onChoose(line[0])} />;
    const professional = edits && canMake && (
        <>
            <ExampleCard offer={edits.offer} onMany={onMany} />
            <ShopLookCard look={edits.offer.shopLook} onOpen={onLook} />
            <PackCard edits={edits} />
        </>
    );
    const seasonal = edits && canMake && season && !inUseLoading && <SeasonCard now={season} inUse={inUse.filter((row) => row.season_ends === season.ends).length} onOpen={onSeason} />;
    const addTo = computer ? ({ id }: ShelfProduct) => choose(id) : onShoot;
    const list = ordering ? (
        <div aria-hidden className="h-96 animate-pulse rounded-3xl bg-foreground/8" />
    ) : edits ? (
        <NextList rows={rows} files={computer} onPhotos={addTo} onOpen={onOpen} onMake={onMake} />
    ) : (
        <ShelfList files={computer} products={products} onPick={addTo} />
    );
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

    if (products.length === 0) {
        return (
            <HomeFrame>
                <div className="space-y-4 rounded-3xl bg-[var(--card-bg)] p-6 text-center">
                    <p className="text-base leading-relaxed text-foreground">{t("photos.noProducts")}</p>
                    <QuietLink href="/products/new" className="inline-flex h-12 items-center rounded-2xl bg-foreground px-6 text-base font-bold text-background">{t("photos.addProduct")}</QuietLink>
                </div>
            </HomeFrame>
        );
    }
    if (computer) {
        return (
            <HomeFrame wide>
                {ready}
                <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_400px]">
                    <PhotoDrop over={over} onChoose={() => choose()} />
                    <PhoneInvite quiet={line.length > 0} onCamera={onWalk} />
                </div>
                {sending}
                <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_400px]">
                    {list}
                    <div className="space-y-5 max-lg:order-first">
                        {progress}
                        {seasonal}
                        {professional}
                    </div>
                </div>
                {input}
            </HomeFrame>
        );
    }
    return (
        <HomeFrame>
            {ready}
            {progress}
            {sending}
            {seasonal}
            {list}
            {professional}
            <SetFooter>
                <div className="flex gap-2">
                    <button type="button" onClick={onWalk} className="flex h-14 min-w-0 flex-1 items-center justify-center gap-2 rounded-2xl bg-foreground px-3 text-base font-bold text-background active:scale-[0.99]">
                        <ScanBarcode className="h-6 w-6" aria-hidden />
                        {t("photos.startWalk")}
                    </button>
                    <button type="button" onClick={() => choose()} className="flex h-14 shrink-0 items-center justify-center gap-2 rounded-2xl border border-foreground/20 px-4 text-base font-bold text-foreground active:bg-foreground/5">
                        <Images className="h-5 w-5" aria-hidden />
                        {t("photos.fromGallery")}
                    </button>
                </div>
            </SetFooter>
            {input}
        </HomeFrame>
    );
}

function HomeFrame({ wide = false, children }: { wide?: boolean; children: ReactNode }) {
    const { t, language } = useLanguage();
    const dir = useTextDir();
    const Back = language === "ar" ? ArrowRight : ArrowLeft;
    return (
        <div dir={dir} data-testid="photos-home" className={cn("mx-auto space-y-5 px-4 pt-3", wide ? "max-w-6xl pb-10" : "min-h-dvh max-w-xl pb-32 md:min-h-0 md:pb-6")}>
            <header className="flex items-center gap-2">
                <QuietLink href="/products" aria-label={t("photos.back")} className="-ms-2 grid h-12 w-12 shrink-0 place-items-center rounded-full text-foreground active:bg-foreground/5">
                    <Back className="h-6 w-6" aria-hidden />
                </QuietLink>
                <h1 className="text-2xl font-bold text-foreground">{t("photos.title")}</h1>
            </header>
            {children}
        </div>
    );
}
