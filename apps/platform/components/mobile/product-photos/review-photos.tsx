"use client";

import { ArrowLeft, ArrowRight, Check, Loader2 } from "lucide-react";
import { useState } from "react";
import { ThumbImg } from "@scheniders/ui/thumb-img";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import type { PhotoEdits } from "@/hooks/use-photo-edits";
import { toast } from "@/hooks/use-toast";
import { PhotoEditRefused } from "@/lib/product-photos/edit-calls";
import { priceOfAll } from "@/lib/product-photos/photo-sets";
import { reviewed, type ReviewPhoto, type ReviewRow } from "@/lib/product-photos/review";
import type { ShelfProduct } from "@/lib/product-photos/shelf";
import { cn, formatIQD } from "@/lib/utils";
import { SetFooter } from "./set-footer";
import { WalletShort } from "./wallet-short";

interface ReviewPhotosProps {
    products: readonly ShelfProduct[];
    edits: PhotoEdits;
    /** One product's photos as large as the screen, to check a label. */
    onLook: (row: ReviewRow) => void;
    onBack: () => void;
}

/** The finished photos of all products on one page, all ticked, and used together: always on a computer, on a phone when many wait (Ali's pick, 25 Dec 2026). */
export function ReviewPhotos({ products, edits, onLook, onBack }: ReviewPhotosProps) {
    const { t, language } = useLanguage();
    const dir = useTextDir();
    const { offer, keep, keepSet } = edits;
    /** What was changed by hand: a photo that comes in meanwhile starts ticked like the others. */
    const [changed, setChanged] = useState<ReadonlyMap<string, boolean>>(() => new Map());
    const [saving, setSaving] = useState(false);
    const [short, setShort] = useState(false);
    const Back = language === "ar" ? ArrowRight : ArrowLeft;

    const rows = reviewed(edits);
    const isOn = (photo: ReviewPhoto) => changed.get(photo.id) ?? photo.first;
    const picked = rows.map((row) => ({ row, photos: row.photos.filter(isOn) })).filter(({ photos }) => photos.length > 0);
    const count = picked.reduce((sum, { photos }) => sum + photos.length, 0);
    const total = rows.reduce((sum, { photos }) => sum + photos.length, 0);
    const price = priceOfAll(picked.map(({ row, photos }) => ({ photos, before: row.set ?? undefined })), offer);
    const nameOf = (id: string) => products.find((product) => product.id === id)?.name ?? "";

    const tick = (row: ReviewRow, photo: ReviewPhoto) => {
        setShort(false);
        const next = new Map(changed).set(photo.id, !isOn(photo));
        // Tries of one photo take the same place on the product: only one of them can be used.
        if (!row.set && !isOn(photo)) for (const { id } of row.photos) if (id !== photo.id) next.set(id, false);
        setChanged(next);
    };
    const tickAll = (on: boolean) => {
        setShort(false);
        setChanged(new Map(rows.flatMap(({ photos }) => photos.map((photo): [string, boolean] => [photo.id, on && photo.first]))));
    };

    const use = async () => {
        setSaving(true);
        setShort(false);
        let used = 0;
        try {
            // One product after the other, so that each takes the free places and the pack the way the price says.
            for (const { row, photos } of picked) {
                if (row.set) await keepSet(row.set, photos.map(({ id }) => id));
                else if (photos[0].single) await keep(photos[0].single);
                used += photos.length;
            }
            toast.success(t("photos.review.used", { count: used }));
            if (used === total) onBack();
        } catch (error) {
            const why = error instanceof PhotoEditRefused ? error.code : null;
            if (used > 0) toast.success(t("photos.review.used", { count: used }));
            if (why === "wallet") {
                setShort(true);
            } else {
                console.error("[product-photos] reviewed photos not used", error);
                toast.error(t(why ? `photos.pro.refused.${why}` : "photos.pro.noAnswer"));
            }
        } finally {
            setSaving(false);
        }
    };

    return (
        <div dir={dir} data-testid="review-photos" className="mx-auto max-w-6xl space-y-5 px-4 pb-48 pt-3 md:pb-10">
            <header className="flex items-center gap-2">
                <button type="button" onClick={onBack} aria-label={t("photos.back")} className="-ms-2 grid h-12 w-12 shrink-0 place-items-center rounded-full text-foreground hover:bg-foreground/5">
                    <Back className="h-6 w-6" aria-hidden />
                </button>
                <div className="min-w-0 flex-1">
                    <h1 className="text-2xl font-bold leading-tight text-foreground">{t("photos.review.title")}</h1>
                    <p className="text-sm text-[var(--foreground-muted)]">{t("photos.review.how")}</p>
                </div>
                {total > 0 && (
                    <button type="button" disabled={saving} onClick={() => tickAll(count === 0)} className="h-11 rounded-full bg-foreground/8 px-4 text-sm font-bold text-foreground">
                        {t(count === 0 ? "photos.pro.all" : "photos.pro.clear")}
                    </button>
                )}
            </header>

            {rows.length === 0 && <p className="rounded-3xl bg-[var(--card-bg)] p-8 text-center text-base text-foreground">{t("photos.compare.nothing")}</p>}
            {/* One new photo each: two products fit side by side. */}
            <div className={cn("grid gap-5", rows.every(({ photos }) => photos.length === 1) && "lg:grid-cols-2")}>
                {rows.map((row) => (
                    <section key={row.key} data-testid="review-row" className="flex items-start gap-3 rounded-3xl bg-[var(--card-bg)] p-3 md:gap-5 md:p-4">
                        <div className="w-28 shrink-0 space-y-2 md:w-36">
                            <span className="relative block">
                                <ThumbImg src={row.original} size={144} alt="" className="aspect-square w-full rounded-2xl object-cover" />
                                <span className="absolute bottom-2 start-2 rounded-full bg-[#1d1715] px-2.5 py-0.5 text-[13px] font-bold text-white">{t("photos.compare.mine")}</span>
                            </span>
                            <h2 className="line-clamp-2 text-base font-bold leading-snug text-foreground">{nameOf(row.productId)}</h2>
                            <button type="button" disabled={saving} onClick={() => onLook(row)} className="h-10 w-full rounded-xl bg-foreground/8 text-sm font-bold text-foreground hover:bg-foreground/12">
                                {t("photos.review.look")}
                            </button>
                        </div>
                        <ul className="grid min-w-0 flex-1 grid-cols-[repeat(auto-fill,minmax(110px,1fr))] md:grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-3">
                            {row.photos.map((photo) => {
                                const on = isOn(photo);
                                const name = photo.words ?? t(`photos.look.${photo.look}`);
                                return (
                                    <li key={photo.id}>
                                        <button type="button" aria-pressed={on} aria-label={t("photos.set.tick", { name })} disabled={saving} onClick={() => tick(row, photo)} className="w-full space-y-1.5">
                                            <span className={cn("relative block overflow-hidden rounded-2xl", on ? "ring-[3px] ring-[#d91f36]" : "opacity-60")}>
                                                <ThumbImg src={photo.url} size={220} alt="" className="aspect-square w-full object-cover" />
                                                <span className={cn("absolute end-2 top-2 grid h-8 w-8 place-items-center rounded-full border-2 border-white shadow-[0_2px_8px_rgba(29,23,21,0.35)]", on ? "bg-[#d91f36] text-white" : "bg-[#1d1715]/35")}>
                                                    {on && <Check className="h-4 w-4" strokeWidth={3} aria-hidden />}
                                                </span>
                                            </span>
                                            <span className={cn("block truncate text-center text-sm text-foreground", on ? "font-bold" : "font-medium")}>{name}</span>
                                        </button>
                                    </li>
                                );
                            })}
                        </ul>
                    </section>
                ))}
            </div>

            {rows.length > 0 && (
                <SetFooter>
                    {short && <WalletShort />}
                    <button type="button" disabled={count === 0 || saving} onClick={() => void use()} className="flex h-14 w-full items-center justify-center gap-2.5 rounded-2xl bg-[#d91f36] text-lg font-bold text-white disabled:opacity-60">
                        {saving && <Loader2 className="h-5 w-5 animate-spin" aria-hidden />}
                        {t("photos.set.use", { count })}
                        {price.iqd > 0 && <bdi className="rounded-full bg-white/20 px-2.5 text-base">{formatIQD(price.iqd)}</bdi>}
                    </button>
                    <p className="text-center text-[13px] leading-relaxed text-[var(--foreground-muted)]">
                        {price.free > 0 && `${t("photos.review.free", { count: price.free })} `}
                        {price.pack > 0 && `${t("photos.pack.takes", { count: price.pack, left: offer.packLeft - price.pack })} `}
                        {price.iqd > 0 && `${t("photos.compare.fee", { fee: formatIQD(price.iqd) })} `}
                        {t("photos.compare.safe")}
                    </p>
                </SetFooter>
            )}
        </div>
    );
}
