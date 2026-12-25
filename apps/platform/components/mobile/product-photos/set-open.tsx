"use client";

import { Loader2, Plus } from "lucide-react";
import { useState } from "react";
import { useLanguage } from "@/hooks/use-language";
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
import { PackSheet } from "./pack-sheet";
import { SetFooter } from "./set-footer";
import { SetTile } from "./set-tile";
import { SetViewer } from "./set-viewer";
import { WalletShort } from "./wallet-short";

interface SetOpenProps {
    set: PhotoSet;
    edits: PhotoEdits;
    onUsed: (urls: readonly string[]) => void;
    onDropped: () => void;
}

/** The photos of a set as they come in: tick the good ones, add more looks, and put them on the product together. */
export function SetOpen({ set, edits: { offer, startSet, keepSet, buyPack, dropSet }, onUsed, onDropped }: SetOpenProps) {
    const { t } = useLanguage();
    const inPlayApp = usePlayApp();
    const [ticked, setTicked] = useState<ReadonlySet<string>>(() => new Set());
    const [viewed, setViewed] = useState<string | null>(null);
    const [adding, setAdding] = useState(false);
    const [starting, setStarting] = useState(false);
    const [saving, setSaving] = useState(false);
    const [short, setShort] = useState(false);
    const [buying, setBuying] = useState(false);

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

    return (
        <>
            <p className="space-y-0.5 px-1">
                <b className="block text-lg leading-snug text-foreground">{set.ready > 0 ? t("photos.set.pick") : set.working > 0 ? t("photos.set.working", { count: set.working }) : t("photos.pro.failed", { count: set.photos.length })}</b>
                <span className="block text-sm leading-relaxed text-[var(--foreground-muted)]">{t(set.ready > 0 ? "photos.set.pickIntro" : "photos.set.leave")}</span>
            </p>
            <ul className={cn("grid gap-3", set.photos.length === 1 ? "mx-auto max-w-sm" : "grid-cols-2")}>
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
            <button type="button" disabled={saving} onClick={() => setAdding(true)} className="flex h-14 w-full items-center justify-center gap-2 rounded-2xl bg-foreground text-base font-bold text-background disabled:opacity-60">
                <Plus className="h-5 w-5" aria-hidden />
                {t("photos.set.add")}
            </button>
            <button type="button" disabled={saving} onClick={drop} className="h-11 w-full rounded-2xl text-base font-bold text-foreground active:bg-foreground/5 disabled:opacity-60">
                {t("photos.set.drop")}
            </button>

            {set.ready > 0 && (
                <SetFooter>
                    {short && <WalletShort />}
                    <button type="button" disabled={chosen.length === 0 || saving} onClick={() => void use()} className="flex h-14 w-full items-center justify-center gap-2.5 rounded-2xl bg-[#d91f36] text-lg font-bold text-white disabled:opacity-60">
                        {saving && <Loader2 className="h-5 w-5 animate-spin" aria-hidden />}
                        {t("photos.set.use", { count: chosen.length })}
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
