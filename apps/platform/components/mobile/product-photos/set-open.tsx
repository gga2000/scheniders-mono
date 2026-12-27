"use client";

import { Loader2, Plus, RotateCcw } from "lucide-react";
import { useState } from "react";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import type { NewPhoto, PhotoEdits } from "@/hooks/use-photo-edits";
import { usePlayApp } from "@/hooks/use-play-app";
import { toast } from "@/hooks/use-toast";
import { PhotoEditRefused } from "@/lib/product-photos/edit-calls";
import type { PhotoFix } from "@/lib/product-photos/edits";
import type { PhotoLook } from "@/lib/product-photos/looks";
import { priceOf, type PhotoSet, type SetPhoto } from "@/lib/product-photos/photo-sets";
import { seasonOf, shownDay } from "@/lib/product-photos/seasons";
import { cn, formatIQD } from "@/lib/utils";
import { AddLookSheet } from "./add-look-sheet";
import { CompareStage } from "./compare-stage";
import { FixSheet } from "./fix-sheet";
import { PackSheet } from "./pack-sheet";
import { SetFooter } from "./set-footer";
import { SetTile } from "./set-tile";
import { SetViewer } from "./set-viewer";
import { StudioFrame } from "./studio-frame";
import { WalletShort } from "./wallet-short";

const MINE = "mine";
const SECOND = "flex h-13 w-full items-center justify-center gap-2 rounded-2xl bg-[var(--card-bg)] px-3 text-[15px] font-bold text-foreground active:bg-foreground/8 disabled:opacity-60";

interface SetOpenProps {
    set: PhotoSet;
    edits: PhotoEdits;
    onUsed: (urls: readonly string[]) => void;
    onDropped: () => void;
}

/** The photos of a set as they come in: tick the good ones, add more looks, and put them on the product together. */
export function SetOpen({ set, edits: { offer, startSet, keepSet, buyPack, dropSet }, onUsed, onDropped }: SetOpenProps) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const inPlayApp = usePlayApp();
    const [ticked, setTicked] = useState<ReadonlySet<string>>(() => new Set(set.photos.length === 1 ? [set.photos[0].id] : []));
    const [viewed, setViewed] = useState<string | null>(null);
    const [adding, setAdding] = useState(false);
    const [wrong, setWrong] = useState(false);
    const [starting, setStarting] = useState(false);
    const [saving, setSaving] = useState(false);
    const [short, setShort] = useState(false);
    const [buying, setBuying] = useState(false);

    /** One photo alone is not ticked: it is shown large, beside the merchant's own. */
    const [first] = set.photos;
    const alone = set.photos.length === 1 && first.url !== null ? { ...first, url: first.url } : null;
    const chosen = set.photos.filter((photo) => photo.url !== null && ticked.has(photo.id));
    const price = priceOf(chosen, offer, set);
    /** Scenes and angles are about to be paid one by one, and a pack is cheaper. */
    const cheaper = !inPlayApp && offer.packs.length > 0 && price.iqd > offer.feeIqd;

    const toggle = (id: string) => {
        setShort(false);
        const next = new Set(ticked);
        if (!next.delete(id)) next.add(id);
        setTicked(next);
    };

    const make = async (look: PhotoLook, words: string | null, inSet: boolean, fix: PhotoFix | null = null): Promise<boolean> => {
        setStarting(true);
        const season = set.seasonEnds === null ? null : seasonOf(look);
        const photo: NewPhoto = {
            productId: set.productId,
            photoUrl: set.replaces,
            background: set.background,
            look,
            setId: set.id,
            inSet,
            ...(words ? { words } : {}),
            ...(fix ? { fix } : {}),
            ...(season ? { season } : {}),
            ...(set.side && look !== "clean" ? { sideUrl: set.side } : {}),
        };
        try {
            const refusals = await startSet([photo]);
            if (refusals.length > 0) toast.error(t(`photos.pro.refused.${refusals[0]}`));
            return refusals.length === 0;
        } catch (error) {
            console.error("[product-photos] photo of a set not started", error);
            toast.error(t("photos.pro.noAnswer"));
            return false;
        } finally {
            setStarting(false);
        }
    };
    const again = ({ look, words, inSet }: SetPhoto, fix: PhotoFix | null = null) => make(look, words, inSet, fix);
    /** The season of the photos that stand in for the main one. */
    const season = set.seasonEnds !== null && chosen.some(({ look }) => seasonOf(look) !== null) ? set.seasonEnds : null;

    const use = async () => {
        setSaving(true);
        setShort(false);
        try {
            await keepSet(set, chosen.map(({ id }) => id));
            onUsed(chosen.flatMap(({ url }) => url ?? []));
        } catch (error) {
            const why = error instanceof PhotoEditRefused ? error.code : null;
            if (why === "wallet") {
                setShort(true);
            } else {
                console.error("[product-photos] photos of a set not used", error);
                toast.error(t(why ? `photos.pro.refused.${why}` : "photos.pro.noAnswer"));
            }
        } finally {
            setSaving(false);
        }
    };

    const drop = () => {
        onDropped();
        dropSet(set).catch((error: unknown) => {
            console.error("[product-photos] set not turned down", error);
            toast.error(t("photos.pro.noAnswer"));
        });
    };

    const footer = set.ready > 0 && (
        <SetFooter beside={alone !== null}>
            {short && <WalletShort />}
            <button type="button" disabled={chosen.length === 0 || saving} onClick={() => void use()} className="flex h-14 w-full items-center justify-center gap-2.5 rounded-2xl bg-[#d91f36] text-lg font-bold text-white disabled:opacity-60">
                {saving && <Loader2 className="h-5 w-5 animate-spin" aria-hidden />}
                {alone ? t("photos.compare.use") : t("photos.set.use", { count: chosen.length })}
                {price.iqd > 0 && <bdi className="rounded-full bg-white/20 px-2.5 text-base">{formatIQD(price.iqd)}</bdi>}
            </button>
            <p className="text-center text-[13px] leading-relaxed text-[var(--foreground-muted)]">
                {price.pack > 0 && `${t("photos.pack.takes", { count: price.pack, left: offer.packLeft - price.pack })} `}
                {price.iqd > 0 && `${t("photos.compare.fee", { fee: formatIQD(price.iqd) })} `}
                {season ? t("photos.season.goes", { date: shownDay(season) }) : t(chosen.some(({ look }) => look === "clean") ? "photos.set.goes" : "photos.compare.safe")}
            </p>
            {cheaper && (
                <button type="button" onClick={() => setBuying(true)} className="block h-11 w-full rounded-2xl text-base font-bold text-foreground underline underline-offset-4 active:bg-foreground/5">
                    {t("photos.pack.cheaper")}
                </button>
            )}
        </SetFooter>
    );
    const others = (
        <button type="button" disabled={saving} onClick={() => setAdding(true)} className={SECOND}>
            <Plus className="h-5 w-5" aria-hidden />
            {t(alone ? "photos.studio.scene" : "photos.set.add")}
        </button>
    );
    const none = (
        <button type="button" disabled={saving} onClick={drop} className="h-11 w-full rounded-2xl text-base font-bold text-foreground active:bg-foreground/5 disabled:opacity-60">
            {t(alone ? "photos.compare.keepMine" : "photos.set.drop")}
        </button>
    );

    return (
        <>
            {alone ? (
                <StudioFrame
                    picture={
                        <div data-testid="set-alone" className="aspect-square w-full [container-type:size]">
                            <CompareStage
                                pictures={[
                                    { id: MINE, url: set.original, label: t("photos.compare.mine"), isNew: false },
                                    { id: alone.id, url: alone.url, label: alone.words ? t("photos.shopLook.yours") : t(`photos.look.${alone.look}`), isNew: true },
                                ]}
                                shown={alone.id}
                                entering={false}
                                onEntered={() => undefined}
                                making={false}
                            />
                        </div>
                    }
                >
                    <p className="text-center text-sm leading-relaxed text-foreground lg:text-start">{t("photos.compare.check")}</p>
                    <div className="grid grid-cols-[1.6fr_1fr] gap-2.5">
                        <button type="button" disabled={saving || starting} onClick={() => setWrong(true)} className={SECOND}>
                            <RotateCcw className="h-[18px] w-[18px] shrink-0" aria-hidden />
                            {t("photos.studio.redo")}
                        </button>
                        {others}
                    </div>
                    {none}
                    {footer}
                </StudioFrame>
            ) : (
                <>
                    <p className="px-0.5">
                        <b className="block text-lg leading-snug text-foreground">{set.ready > 0 ? t("photos.set.pick") : set.working > 0 ? t("photos.set.working", { count: set.working }) : t("photos.pro.failed", { count: set.photos.length })}</b>
                        <span className="block text-sm leading-relaxed text-[var(--foreground-muted)]">{t(set.ready > 0 ? "photos.set.pickIntro" : "photos.set.leave")}</span>
                    </p>
                    <ul className={cn("grid gap-x-3 gap-y-4", set.photos.length === 1 ? "mx-auto max-w-lg" : "grid-cols-2 md:grid-cols-[repeat(auto-fill,minmax(240px,1fr))] md:gap-4")}>
                        {set.photos.map((photo) => (
                            <li key={photo.id}>
                                <SetTile
                                    photo={photo}
                                    original={set.original}
                                    ticked={ticked.has(photo.id)}
                                    busy={starting || saving}
                                    onTick={() => toggle(photo.id)}
                                    onView={() => setViewed(photo.id)}
                                    onAgain={() => void again(photo)}
                                />
                            </li>
                        ))}
                    </ul>
                    <div className="mx-auto max-w-xl space-y-2">
                        {others}
                        {none}
                    </div>
                    {footer}
                </>
            )}

            {wrong && alone && (
                <div dir={dir} className="fixed inset-0 z-[60] mb-0">
                    <FixSheet
                        photo={alone}
                        original={set.original}
                        busy={starting}
                        onMake={async (fix) => {
                            if (await again(alone, fix)) setWrong(false);
                        }}
                        onClose={() => setWrong(false)}
                    />
                </div>
            )}
            {buying && <PackSheet edits={{ offer, buyPack }} onClose={() => setBuying(false)} />}
            {viewed && (
                <SetViewer
                    set={set}
                    first={viewed}
                    ticked={ticked}
                    busy={starting}
                    onTick={toggle}
                    onAgain={async (photo, fix) => {
                        if (await again(photo, fix)) setViewed(null);
                    }}
                    onClose={() => setViewed(null)}
                />
            )}
            {adding && (
                <AddLookSheet
                    offer={offer}
                    hasSide={set.side !== null}
                    busy={starting}
                    onMake={async (look, words) => {
                        if (await make(look, words, false)) setAdding(false);
                    }}
                    onClose={() => setAdding(false)}
                />
            )}
        </>
    );
}
