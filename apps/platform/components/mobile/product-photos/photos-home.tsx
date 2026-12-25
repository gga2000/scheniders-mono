"use client";

import { ArrowLeft, ArrowRight, Images, ScanBarcode } from "lucide-react";
import { useRef } from "react";
import { QuietLink } from "@/components/layout/quiet-link";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import type { PhotoEdits } from "@/hooks/use-photo-edits";
import type { PhotoQueue, WaitingPhoto } from "@/lib/product-photos/queue";
import type { ShelfProduct } from "@/lib/product-photos/shelf";
import { cn } from "@/lib/utils";
import { DISPLAY } from "./display-font";
import { PackCard } from "./pack-card";
import { ProCard } from "./pro-card";
import { ProStayed } from "./pro-stayed";
import { SetCard } from "./set-card";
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
    onFiles: (files: File[]) => void;
    onPro: () => void;
    onCompare: () => void;
    /** Photo sets: a product's own when it is given, else the choice of one. */
    onSet: (productId?: string) => void;
}

/** What is left to shoot, and the two ways to do it: walk the shelf, or use photos already on the phone. */
export function PhotosHome({ products, queue, waiting, edits, onWalk, onShoot, onFiles, onPro, onCompare, onSet }: PhotosHomeProps) {
    const { t, language } = useLanguage();
    const dir = useTextDir();
    const picker = useRef<HTMLInputElement>(null);
    const Back = language === "ar" ? ArrowRight : ArrowLeft;
    const left = products.filter((p) => p.photos === 0).length;
    const done = products.length - left;
    const onTheirWay = waiting.filter((photo) => !photo.pro?.landed);
    const asking = waiting.filter((photo) => photo.pro?.landed && !photo.pro.refused).length;

    return (
        <div dir={dir} data-testid="photos-home" className="mx-auto min-h-dvh max-w-xl space-y-5 px-4 pb-32 pt-3">
            <header className="flex items-center gap-2">
                <QuietLink href="/products" aria-label={t("photos.back")} className="-ms-2 grid h-12 w-12 shrink-0 place-items-center rounded-full text-foreground active:bg-foreground/5">
                    <Back className="h-6 w-6" aria-hidden />
                </QuietLink>
                <h1 className="text-2xl font-bold text-foreground">{t("photos.title")}</h1>
            </header>

            {products.length === 0 ? (
                <div className="space-y-4 rounded-3xl bg-[var(--card-bg)] p-6 text-center">
                    <p className="text-base leading-relaxed text-foreground">{t("photos.noProducts")}</p>
                    <QuietLink href="/products/new" className="inline-flex h-12 items-center rounded-2xl bg-foreground px-6 text-base font-bold text-background">{t("photos.addProduct")}</QuietLink>
                </div>
            ) : (
                <>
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
                    <WaitingLine queue={queue} waiting={onTheirWay} />
                    <ProStayed queue={queue} waiting={waiting} />
                    {edits && products.some((product) => product.imageUrl) && <ProCard edits={edits} asking={asking} onPick={onPro} onCompare={onCompare} />}
                    {edits && products.some((product) => product.imageUrl) && <SetCard sets={edits.sets} onOpen={onSet} />}
                    {edits && products.some((product) => product.imageUrl) && <PackCard edits={edits} />}
                    <ShelfList products={products} onPick={onShoot} />

                    <div className="fixed inset-x-0 bottom-0 z-10 mb-0 border-t border-[var(--card-border)] bg-[var(--background)] px-4 pb-[max(16px,env(safe-area-inset-bottom))] pt-3">
                        <div className="mx-auto flex max-w-xl gap-2">
                            <button type="button" onClick={onWalk} className="flex h-14 min-w-0 flex-1 items-center justify-center gap-2 rounded-2xl bg-foreground px-3 text-base font-bold text-background active:scale-[0.99]">
                                <ScanBarcode className="h-6 w-6" aria-hidden />
                                {t("photos.startWalk")}
                            </button>
                            <button type="button" onClick={() => picker.current?.click()} className="flex h-14 shrink-0 items-center justify-center gap-2 rounded-2xl border border-foreground/20 px-4 text-base font-bold text-foreground active:bg-foreground/5">
                                <Images className="h-5 w-5" aria-hidden />
                                {t("photos.fromGallery")}
                            </button>
                        </div>
                    </div>
                    <input
                        ref={picker}
                        type="file"
                        accept="image/*"
                        multiple
                        hidden
                        onChange={(e) => {
                            onFiles(Array.from(e.currentTarget.files ?? []));
                            e.currentTarget.value = "";
                        }}
                    />
                </>
            )}
        </div>
    );
}
