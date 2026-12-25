"use client";

import { ArrowLeft, ArrowRight } from "lucide-react";
import { useState } from "react";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import type { PhotoEdits } from "@/hooks/use-photo-edits";
import { useComputer } from "@/hooks/use-phone-screen";
import type { ShelfProduct } from "@/lib/product-photos/shelf";
import { CompareEnd } from "./compare-end";
import { SetOpen } from "./set-open";
import { SetStart } from "./set-start";
import { ShelfList } from "./shelf-list";

interface PhotoSetPageProps {
    products: readonly ShelfProduct[];
    /** Null until one is chosen. It has a photo. */
    product: ShelfProduct | null;
    edits: PhotoEdits;
    /** New photos not decided yet: they may take the free places first. */
    open: number;
    onPick: (productId: string) => void;
    onChoose: () => void;
    onShoot: () => void;
    onBack: () => void;
}

/** Several photos of one product out of one shot: choose it, have a set made, use the ones that came out well (Ali's pick C, 25 Dec 2026). */
export function PhotoSetPage({ products, product, edits, open, onPick, onChoose, onShoot, onBack }: PhotoSetPageProps) {
    const { t, language } = useLanguage();
    const dir = useTextDir();
    const computer = useComputer();
    /** What came of it: the photos put on the product, or none. */
    const [used, setUsed] = useState<readonly string[] | null>(null);
    const Back = language === "ar" ? ArrowRight : ArrowLeft;
    const shot = products.filter(({ imageUrl }) => imageUrl);
    const set = edits.sets.find(({ productId }) => productId === product?.id);

    if (used) {
        return (
            <div dir={dir} className="fixed inset-0 z-[60] flex flex-col">
                <CompareEnd used={used} decided words={{ used: "photos.set.end", more: "photos.set.another" }} onMore={onChoose} onClose={onBack} />
            </div>
        );
    }
    return (
        <div dir={dir} data-testid="photo-set" className="mx-auto min-h-dvh max-w-xl space-y-5 px-4 pb-56 pt-3 md:min-h-0 md:pb-6">
            <header className="flex items-center gap-2">
                <button type="button" onClick={onBack} aria-label={t("photos.back")} className="-ms-2 grid h-12 w-12 shrink-0 place-items-center rounded-full text-foreground active:bg-foreground/5">
                    <Back className="h-6 w-6" aria-hidden />
                </button>
                <div className="min-w-0">
                    <h1 className="text-2xl font-bold leading-tight text-foreground">{t(product ? "photos.set.title" : "photos.set.which")}</h1>
                    {product && <p className="truncate text-sm text-[var(--foreground-muted)]">{product.name}</p>}
                </div>
            </header>
            {product?.imageUrl && set && <SetOpen key={set.id} set={set} edits={edits} onUsed={setUsed} onDropped={() => setUsed([])} />}
            {product?.imageUrl && !set && <SetStart productId={product.id} photo={product.imageUrl} edits={edits} open={open} />}
            {!product && shot.length > 0 && <ShelfList products={shot} chosen={null} onPick={({ id }) => onPick(id)} />}
            {!product && shot.length === 0 && (
                <div className="space-y-4 rounded-3xl bg-[var(--card-bg)] p-6 text-center">
                    <p className="text-base leading-relaxed text-foreground">{t("photos.set.noProducts")}</p>
                    <button type="button" onClick={onShoot} className="h-12 rounded-2xl bg-foreground px-6 text-base font-bold text-background">{t(computer ? "photos.add.more" : "photos.startWalk")}</button>
                </div>
            )}
        </div>
    );
}
