"use client";

import { ArrowLeft, ArrowRight, Loader2, Undo2 } from "lucide-react";
import { useMemo, useState } from "react";
import { usePhotoBackground } from "@/hooks/use-photo-background";
import { usePhotosInUse, type PhotoEdits } from "@/hooks/use-photo-edits";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { useComputer } from "@/hooks/use-phone-screen";
import { toast } from "@/hooks/use-toast";
import { PhotoEditRefused } from "@/lib/product-photos/edit-calls";
import { photoTiles, type PhotoTile, type PhotoTry } from "@/lib/product-photos/edit-groups";
import { BACKGROUND_COLOR } from "@/lib/product-photos/edits";
import { searchShelf, type ShelfProduct } from "@/lib/product-photos/shelf";
import { cn } from "@/lib/utils";
import { BackgroundPicker } from "./background-picker";
import { ProCost } from "./pro-cost";
import { ProTile } from "./pro-tile";
import { SetFooter } from "./set-footer";
import { ShelfSearch } from "./shelf-search";

/** Photos made at one go: as many as one person looks through afterwards without tiring. */
const MOST_AT_ONCE = 12;
/** Photos drawn at first, and with every "show more": hundreds at once stall a mid-range phone. */
const PAGE = 60;

const GRID = "grid grid-cols-3 md:grid-cols-5 gap-x-2.5 gap-y-3.5";
const HEADING = "text-lg font-bold text-foreground";

interface ProPhotosProps {
    products: readonly ShelfProduct[];
    edits: PhotoEdits;
    /** New photos not decided yet: they may take the free places first. */
    open: number;
    onBack: () => void;
    /** The new one of this product was tapped. */
    onCompare: (productId: string) => void;
    /** Some are being made now: he is told when they are ready. */
    onStarted: () => void;
    onShoot: () => void;
}

/** The photos the shop already has, made professional on one background: pick one or many. */
export function ProPhotos({ products, edits, open, onBack, onCompare, onStarted, onShoot }: ProPhotosProps) {
    const { t, language } = useLanguage();
    const dir = useTextDir();
    const computer = useComputer();
    const { offer, groups, start, keep, restore } = edits;
    const { photos: inUse, loading } = usePhotosInUse();
    const [background, setBackground] = usePhotoBackground();
    const [query, setQuery] = useState("");
    const [picks, setPicks] = useState<ReadonlySet<string>>(() => new Set());
    const [drawn, setDrawn] = useState(PAGE);
    const [starting, setStarting] = useState(false);
    const [restoring, setRestoring] = useState<string | null>(null);
    const Back = language === "ar" ? ArrowRight : ArrowLeft;

    const { own, done } = useMemo(() => photoTiles(products, groups, inUse), [products, groups, inUse]);
    const found = useMemo(() => new Set(searchShelf(products, query).map((product) => product.id)), [products, query]);
    const ownFound = own.filter((tile) => found.has(tile.product.id));
    const doneFound = done.filter((tile) => found.has(tile.product.id));
    const total = own.length + done.length;
    // One picked a moment ago may be on its way meanwhile.
    const isPicked = (tile: PhotoTile) => picks.has(tile.key) && !tile.state;
    const picked = [...own, ...done].filter(isPicked);
    const free = ownFound.filter((tile) => !tile.state);

    const tap = (tile: PhotoTile) => {
        if (tile.state) {
            onCompare(tile.product.id);
            return;
        }
        if (!isPicked(tile) && picked.length >= MOST_AT_ONCE) {
            toast({ title: t("photos.pro.most", { count: MOST_AT_ONCE }) });
            return;
        }
        const next = new Set(picked.map(({ key }) => key));
        if (!next.delete(tile.key)) next.add(tile.key);
        setPicks(next);
    };

    const make = async () => {
        setStarting(true);
        try {
            const refusals = await start(picked.map(({ product, photo }) => ({ productId: product.id, photo })), background);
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

    const tileOf = (tile: PhotoTile) => <ProTile key={tile.key} tile={tile} picked={isPicked(tile)} background={background} onTap={() => tap(tile)} />;

    return (
        <div dir={dir} data-testid="pro-photos" className="mx-auto min-h-dvh max-w-xl space-y-6 px-4 pb-44 pt-3 md:min-h-0 md:max-w-4xl md:pb-6">
            <header className="flex items-center gap-2">
                <button type="button" onClick={onBack} aria-label={t("photos.back")} className="-ms-2 grid h-12 w-12 shrink-0 place-items-center rounded-full text-foreground active:bg-foreground/5">
                    <Back className="h-6 w-6" aria-hidden />
                </button>
                <h1 className="text-2xl font-bold text-foreground">{t("photos.pro.title")}</h1>
            </header>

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
                    <section className="space-y-3 rounded-3xl bg-[var(--card-bg)] p-4">
                        <BackgroundPicker value={background} onChange={setBackground} />
                        <p className="text-sm leading-relaxed text-[var(--foreground-muted)]">{t("photos.pro.hint")}</p>
                    </section>

                    <section className="space-y-3">
                        <div className="flex min-h-11 items-center justify-between gap-3">
                            <h2 className={HEADING}>{t("photos.pro.pick")}</h2>
                            {picked.length > 0 ? (
                                <button type="button" onClick={() => setPicks(new Set())} className="h-11 rounded-full bg-foreground/8 px-4 text-sm font-bold text-foreground">{t("photos.pro.clear")}</button>
                            ) : free.length > 1 && (
                                <button type="button" onClick={() => setPicks(new Set(free.slice(0, MOST_AT_ONCE).map(({ key }) => key)))} className="h-11 rounded-full bg-foreground/8 px-4 text-sm font-bold text-foreground">
                                    {free.length > MOST_AT_ONCE ? t("photos.pro.first", { count: MOST_AT_ONCE }) : t("photos.pro.all")}
                                </button>
                            )}
                        </div>
                        {total > MOST_AT_ONCE && <ShelfSearch query={query} onChange={setQuery} />}
                        {own.length === 0 && <p className="text-base leading-relaxed text-[var(--foreground-muted)]">{t("photos.pro.allDone")}</p>}
                        {ownFound.length + doneFound.length === 0 && <p className="px-1 py-6 text-center text-base text-[var(--foreground-muted)]">{t("photos.noMatch")}</p>}
                        <div className={cn(GRID, "empty:hidden")}>{ownFound.slice(0, drawn).map(tileOf)}</div>
                        {ownFound.length > drawn && (
                            <button type="button" onClick={() => setDrawn(drawn + PAGE)} className="h-12 w-full rounded-2xl border border-foreground/20 text-base font-bold text-foreground active:bg-foreground/5">{t("photos.pro.more")}</button>
                        )}
                    </section>

                    {doneFound.length > 0 && (
                        <section className="space-y-3">
                            <h2 className={HEADING}>{t("photos.pro.done")}</h2>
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
                        <p aria-live="polite" className="text-center text-sm leading-relaxed text-[var(--foreground-muted)]">
                            <ProCost offer={offer} count={Math.max(1, picked.length)} open={open} />
                        </p>
                        <button
                            type="button"
                            onClick={() => void make()}
                            disabled={picked.length === 0 || starting}
                            className={cn("flex h-14 w-full items-center justify-center gap-2.5 rounded-2xl text-lg font-bold", picked.length > 0 ? "bg-[#d91f36] text-white disabled:opacity-70" : "bg-foreground/15 text-foreground/50")}
                        >
                            {starting && <Loader2 className="h-5 w-5 animate-spin" aria-hidden />}
                            {!starting && picked.length > 0 && <span aria-hidden style={{ backgroundColor: BACKGROUND_COLOR[background] }} className="h-5 w-5 rounded-full ring-2 ring-white/70" />}
                            {starting ? t("photos.pro.starting") : t("photos.pro.start", { count: picked.length })}
                        </button>
                    </SetFooter>
                </>
            )}
        </div>
    );
}
