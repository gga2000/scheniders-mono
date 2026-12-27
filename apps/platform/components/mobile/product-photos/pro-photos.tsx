"use client";

import { Loader2, Undo2, WandSparkles } from "lucide-react";
import Image from "next/image";
import { useMemo, useState } from "react";
import { usePhotoBackground } from "@/hooks/use-photo-background";
import { usePhotosInUse, type PhotoEdits } from "@/hooks/use-photo-edits";
import { useProductSalesQuery } from "@/hooks/use-product-sales-query";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { useComputer } from "@/hooks/use-phone-screen";
import { toast } from "@/hooks/use-toast";
import { PhotoEditRefused } from "@/lib/product-photos/edit-calls";
import { photoTiles, type PhotoTile, type PhotoTry } from "@/lib/product-photos/edit-groups";
import { MOST_AT_ONCE } from "@/lib/product-photos/edits";
import { mainPhotos } from "@/lib/product-photos/next-steps";
import { SEASON_LOOK, seasonOf, shownDay, type SeasonNow } from "@/lib/product-photos/seasons";
import { searchShelf, type ShelfProduct } from "@/lib/product-photos/shelf";
import { cn } from "@/lib/utils";
import { BackgroundPicker } from "./background-picker";
import { ManyLook, type ManyWhat } from "./many-look";
import { ManyPrice } from "./many-price";
import { ProTile } from "./pro-tile";
import { lookPicture } from "./look-picture";
import { PhotosHeader } from "./photos-header";
import { SetFooter } from "./set-footer";
import { ShelfSearch } from "./shelf-search";

/** Photos picked at one go: a whole shop for most, and still less than a shop may have made in a day. */
const MOST_PICKED = 2 * MOST_AT_ONCE;
/** Best sellers that are picked already for a season. */
const BEST = 6;
/** Fewer than this are found without a search. */
const SEARCH_FROM = 12;
/** Photos drawn at first, and with every "show more": hundreds at once stall a mid-range phone. */
const PAGE = 60;

const GRID = "grid grid-cols-3 gap-2.5 md:grid-cols-[repeat(auto-fill,minmax(160px,1fr))] md:gap-3.5";
const HEADING = "pt-2 text-lg font-bold text-foreground";
const SMALL = "h-11 rounded-full px-2 text-[15px] font-bold text-[var(--foreground-muted)] hover:text-foreground";

/** What is chosen, until it is asked for. */
export interface ManyDraft {
    what: ManyWhat;
    /** Null until something was tapped: then the whole shop is picked, or a season's best sellers. */
    picks: ReadonlySet<string> | null;
}
export const NOTHING_CHOSEN: ManyDraft = { what: "look", picks: null };

interface ProPhotosProps {
    products: readonly ShelfProduct[];
    edits: PhotoEdits;
    /** Photos for this season, in the place of the main ones until it is over. Null for photos that stay. */
    season: SeasonNow | null;
    draft: ManyDraft;
    onDraft: (draft: ManyDraft) => void;
    /** Choose the look of the shop. */
    onLook: () => void;
    /** New photos not decided yet: they may take the free places first. */
    open: number;
    onBack: () => void;
    /** The new one of this product was tapped. */
    onCompare: (productId: string) => void;
    /** Some are being made now: he is told when they are ready. */
    onStarted: () => void;
    onShoot: () => void;
}

/** New photos of many products at one go, up to the whole shop: clean ones, the shop's own look, or a season's. */
export function ProPhotos({ products, edits, season, draft: { what, picks }, onDraft, onLook, open, onBack, onCompare, onStarted, onShoot }: ProPhotosProps) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const computer = useComputer();
    const { offer, groups, startMany, keep, restore } = edits;
    const { photos: inUse, loading: inUseLoading } = usePhotosInUse();
    const { sales, loaded, unavailable } = useProductSalesQuery();
    const loading = inUseLoading || !(loaded || unavailable);
    const [background, setBackground] = usePhotoBackground(offer.shopLook);
    const clean = what === "clean" && !season;
    const [query, setQuery] = useState("");
    const setPicks = (next: ReadonlySet<string>) => onDraft({ what, picks: next });
    const [drawn, setDrawn] = useState(PAGE);
    const [starting, setStarting] = useState(false);
    const [restoring, setRestoring] = useState<string | null>(null);

    const { own, done } = useMemo(() => {
        const tiles = photoTiles(products, groups, inUse);
        if (clean) return { own: tiles.own, done: tiles.done.filter(({ from }) => from?.look === "clean") };
        const all = mainPhotos(products, edits, (id) => sales.get(id)?.timesSold ?? 0);
        if (!season) return { own: all, done: [] };
        const up = tiles.done.filter(({ from }) => from && seasonOf(from.look) !== null && from.season_ends !== null);
        const dressed = new Set(up.map(({ key }) => key));
        return { own: all.filter(({ key }) => !dressed.has(key)), done: up };
    }, [products, groups, inUse, edits, sales, clean, season]);
    /** Until something is tapped: what sells most for a season, else every product by its main photo. */
    const chosen = useMemo(
        () =>
            picks ??
            new Set(
                own
                    .filter(({ product, photo, state }) => !state && (season ? (sales.get(product.id)?.timesSold ?? 0) > 0 : photo === product.imageUrl))
                    .slice(0, season ? BEST : MOST_PICKED)
                    .map(({ key }) => key),
            ),
        [picks, season, own, sales],
    );
    const found = useMemo(() => new Set(searchShelf(products, query).map((product) => product.id)), [products, query]);
    const ownFound = own.filter((tile) => found.has(tile.product.id));
    const doneFound = done.filter((tile) => found.has(tile.product.id));
    const total = own.length + done.length;
    // One picked a moment ago may be on its way meanwhile.
    const isPicked = (tile: PhotoTile) => chosen.has(tile.key) && !tile.state;
    const picked = [...own, ...done].filter(isPicked);
    const free = ownFound.filter((tile) => !tile.state);

    const tap = (tile: PhotoTile) => {
        if (tile.state) {
            onCompare(tile.product.id);
            return;
        }
        if (!isPicked(tile) && picked.length >= MOST_PICKED) {
            toast({ title: t("photos.pro.most", { count: MOST_PICKED }) });
            return;
        }
        const next = new Set(picked.map(({ key }) => key));
        if (!next.delete(tile.key)) next.add(tile.key);
        setPicks(next);
    };

    const make = async () => {
        setStarting(true);
        try {
            const refusals = await startMany({
                photos: picked.map(({ product, photo }) => ({ productId: product.id, photoUrl: photo })),
                background,
                look: clean ? "clean" : "auto",
                ...(season ? { season: season.season } : {}),
            });
            if (refusals.length > 0) toast.error(t("photos.pro.stayed", { count: refusals.length }), t(`photos.pro.refused.${refusals[0]}`));
            if (refusals.length < picked.length) {
                toast.success(t("photos.make.started"), t("photos.make.startedHow"));
                onStarted();
            }
        } catch (error) {
            console.error("[product-photos] photos not started", error);
            toast.error(t("photos.pro.notStarted"));
        } finally {
            setStarting(false);
        }
    };

    const notSwapped = (error: unknown) => {
        console.error("[product-photos] photo not swapped", error);
        toast.error(t(error instanceof PhotoEditRefused ? `photos.pro.refused.${error.code}` : "photos.pro.noAnswer"));
    };
    const bringBack = async ({ key, product }: PhotoTile, one: PhotoTry) => {
        setRestoring(key);
        try {
            await restore(one);
            toast.success(t("photos.pro.restored"), {
                description: product.name,
                action: { label: t("photos.pro.again"), onClick: () => void keep(one).catch(notSwapped) },
            });
        } catch (error) {
            notSwapped(error);
        } finally {
            setRestoring(null);
        }
    };

    const tileOf = (tile: PhotoTile) => <ProTile key={tile.key} tile={tile} picked={isPicked(tile)} background={clean ? background : null} onTap={() => tap(tile)} />;

    return (
        <div dir={dir} data-testid="pro-photos" className="mx-auto min-h-dvh max-w-xl space-y-4 px-4 pb-48 pt-3 md:min-h-0 md:max-w-[1480px] md:pb-6 md:pt-4">
            <PhotosHeader title={t(season ? `photos.season.title.${season.season}` : "photos.next.several")} onBack={onBack}>
                {!loading &&
                    (picked.length > 0 ? (
                        <button type="button" onClick={() => setPicks(new Set())} className={SMALL}>{t("photos.pro.clear")}</button>
                    ) : free.length > 1 && (
                        <button type="button" onClick={() => setPicks(new Set(free.slice(0, MOST_PICKED).map(({ key }) => key)))} className={SMALL}>
                            {free.length > MOST_PICKED ? t("photos.pro.first", { count: MOST_PICKED }) : t("photos.many.all", { count: free.length })}
                        </button>
                    ))}
            </PhotosHeader>

            {loading ? (
                <div aria-hidden className={GRID}>
                    {Array.from({ length: 9 }, (_, i) => <div key={i} className="aspect-square animate-pulse rounded-2xl bg-foreground/8" />)}
                </div>
            ) : total === 0 ? (
                <div className="space-y-4 rounded-3xl bg-[var(--card-bg)] p-6 text-center">
                    <p className="text-base leading-relaxed text-foreground">{t("photos.pro.noPhotos")}</p>
                    <button type="button" onClick={onShoot} className="h-12 rounded-2xl bg-foreground px-6 text-base font-bold text-background">{t(computer ? "photos.add.more" : "photos.startWalk")}</button>
                </div>
            ) : (
                <>
                    {season ? (
                        <section className="flex items-center gap-3.5">
                            <Image src={lookPicture(SEASON_LOOK[season.season])} alt="" width={200} height={200} unoptimized className="h-24 w-24 shrink-0 rounded-[20px] object-cover" />
                            <p className="min-w-0 text-[15px] leading-relaxed text-foreground">
                                {t("photos.season.how", { date: shownDay(season.ends) })} <span className="text-[var(--foreground-muted)]">{t("photos.season.pick")}</span>
                            </p>
                        </section>
                    ) : (
                        <div className="space-y-3 lg:flex lg:items-center lg:justify-between lg:gap-8 lg:space-y-0">
                            <ManyLook offer={offer} value={what} onChange={(next) => onDraft({ what: next, picks })} />
                            {clean ? (
                                <div className="lg:w-[430px]">
                                    <BackgroundPicker value={background} onChange={setBackground} />
                                </div>
                            ) : (
                                <button type="button" onClick={onLook} className="flex h-11 items-center text-base font-bold text-foreground underline underline-offset-4">
                                    {t(offer.shopLook ? "photos.shopLook.change" : "photos.shopLook.choose")}
                                </button>
                            )}
                        </div>
                    )}

                    <section className="space-y-3">
                        {total > SEARCH_FROM && (
                            <div className="md:w-80">
                                <ShelfSearch query={query} onChange={setQuery} />
                            </div>
                        )}
                        {own.length === 0 && <p className="text-base leading-relaxed text-[var(--foreground-muted)]">{t("photos.pro.allDone")}</p>}
                        {ownFound.length + doneFound.length === 0 && <p className="px-1 py-6 text-center text-base text-[var(--foreground-muted)]">{t("photos.noMatch")}</p>}
                        <div className={cn(GRID, "empty:hidden")}>{ownFound.slice(0, drawn).map(tileOf)}</div>
                        {ownFound.length > drawn && (
                            <button type="button" onClick={() => setDrawn(drawn + PAGE)} className="h-12 w-full rounded-2xl bg-[var(--card-bg)] text-base font-bold text-foreground">{t("photos.pro.more")}</button>
                        )}
                    </section>

                    {doneFound.length > 0 && (
                        <section className="space-y-3">
                            <h2 className={HEADING}>{t(season ? "photos.season.done" : "photos.pro.done")}</h2>
                            <div className={GRID}>
                                {doneFound.slice(0, drawn).map((tile) => {
                                    const { key, from, state } = tile;
                                    return (
                                        <div key={key} className="flex flex-col gap-1.5">
                                            {tileOf(tile)}
                                            {from && !state && (
                                                <button type="button" onClick={() => void bringBack(tile, from)} disabled={restoring !== null} className="flex h-11 w-full items-center justify-center gap-1 rounded-xl bg-foreground/8 text-[13px] font-bold text-foreground">
                                                    {restoring === key ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Undo2 className="h-4 w-4 shrink-0" aria-hidden />}
                                                    {t("photos.pro.restore")}
                                                </button>
                                            )}
                                        </div>
                                    );
                                })}
                            </div>
                        </section>
                    )}

                    <SetFooter>
                        <ManyPrice offer={offer} count={picked.length} clean={clean} open={open} />
                        <button
                            type="button"
                            onClick={() => void make()}
                            disabled={picked.length === 0 || starting}
                            className={cn("flex h-14 w-full items-center justify-center gap-2.5 rounded-2xl text-lg font-bold", picked.length > 0 ? "bg-[#d91f36] text-white disabled:opacity-70" : "bg-foreground/15 text-foreground/50")}
                        >
                            {starting ? <Loader2 className="h-5 w-5 animate-spin" aria-hidden /> : <WandSparkles className="h-5 w-5" aria-hidden />}
                            {starting ? t("photos.pro.starting") : t("photos.pro.start", { count: picked.length })}
                        </button>
                    </SetFooter>
                </>
            )}
        </div>
    );
}
