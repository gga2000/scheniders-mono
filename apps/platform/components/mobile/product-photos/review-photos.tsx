"use client";

import { Loader2 } from "lucide-react";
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
import { ExampleCorner } from "./example-corner";
import { PhotosHeader } from "./photos-header";
import { PickTick } from "./pick-tick";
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
    const { t } = useLanguage();
    const dir = useTextDir();
    const { offer, keep, keepSet } = edits;
    /** What was changed by hand: a photo that comes in meanwhile starts ticked like the others. */
    const [changed, setChanged] = useState<ReadonlyMap<string, boolean>>(() => new Map());
    const [saving, setSaving] = useState(false);
    const [short, setShort] = useState(false);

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
        <div dir={dir} data-testid="review-photos" className="mx-auto max-w-xl space-y-4 px-4 pb-48 pt-3 md:max-w-[1480px] md:pb-10 md:pt-4">
            <PhotosHeader title={t("photos.review.title", { count: total })} under={total > 0 && t("photos.review.how")} onBack={onBack}>
                {total > 0 && (
                    <button type="button" disabled={saving} onClick={() => tickAll(count === 0)} className="h-11 rounded-full px-2 text-[15px] font-bold text-[var(--foreground-muted)] hover:text-foreground">
                        {t(count === 0 ? "photos.pro.all" : "photos.pro.clear")}
                    </button>
                )}
            </PhotosHeader>

            {rows.length === 0 && <p className="rounded-3xl bg-[var(--card-bg)] p-8 text-center text-base text-foreground">{t("photos.compare.nothing")}</p>}
            <div className="grid grid-cols-2 gap-x-3 gap-y-4 md:grid-cols-[repeat(auto-fill,minmax(220px,1fr))] md:gap-x-4 md:gap-y-5">
                {rows.map((row) => {
                    const name = nameOf(row.productId);
                    return (
                        // Each product's photos stand on the same wall as the others'.
                        <section key={row.key} data-testid="review-row" aria-label={name} className="contents">
                            {row.photos.map((photo) => {
                                const on = isOn(photo);
                                const look = photo.words ?? t(`photos.look.${photo.look}`);
                                return (
                                    <div key={photo.id} className="min-w-0">
                                        <div className="relative">
                                            <button type="button" disabled={saving} onClick={() => onLook(row)} aria-label={t("photos.set.open", { name: `${name}، ${look}` })} className="relative block aspect-square w-full overflow-hidden rounded-[22px] bg-foreground/8">
                                                <ThumbImg src={photo.url} size={260} alt="" className={cn("h-full w-full object-cover", !on && "opacity-50")} />
                                                <ExampleCorner className="bottom-2 end-2 w-[34%] rounded-2xl border-[3px]">
                                                    <ThumbImg src={row.original} size={80} alt="" className="h-full w-full object-cover" />
                                                </ExampleCorner>
                                            </button>
                                            {/* As large as a thumb needs, around a smaller circle. */}
                                            <button type="button" aria-pressed={on} aria-label={t("photos.set.tick", { name: look })} disabled={saving} onClick={() => tick(row, photo)} className="absolute end-0 top-0 grid h-13 w-13 place-items-center">
                                                <PickTick on={on} className="h-8 w-8" />
                                            </button>
                                        </div>
                                        <p className="mt-2 px-0.5">
                                            <b className="line-clamp-1 text-[15px] font-semibold leading-snug text-foreground">{name}</b>
                                            <span className="line-clamp-1 text-[13px] text-[var(--foreground-muted)]">{look}</span>
                                        </p>
                                    </div>
                                );
                            })}
                        </section>
                    );
                })}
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
