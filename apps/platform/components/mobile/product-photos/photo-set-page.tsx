"use client";

import { ArrowLeft, ArrowRight } from "lucide-react";
import { useState } from "react";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import type { PhotoEdits } from "@/hooks/use-photo-edits";
import { toast } from "@/hooks/use-toast";
import type { PhotoSet } from "@/lib/product-photos/photo-sets";
import type { ShelfProduct } from "@/lib/product-photos/shelf";
import { CompareEnd } from "./compare-end";
import { SetOpen } from "./set-open";

interface PhotoSetPageProps {
    product: ShelfProduct;
    /** Null once it is decided. */
    set: PhotoSet | null;
    edits: PhotoEdits;
    /** The new photos put on their products since the choosing began, single ones too. */
    used: readonly string[];
    onUsed: (urls: readonly string[]) => void;
    /** Goes on to the next photos that wait for a choice. Null when these are the last. */
    onNext: (() => void) | null;
    /** Make more photos. */
    onMore: () => void;
    onBack: () => void;
}

/** Several photos of one product out of one shot: use the ones that came out well (Ali's pick C, 25 Dec 2026), then on to the next product. */
export function PhotoSetPage({ product, set, edits, used, onUsed, onNext, onMore, onBack }: PhotoSetPageProps) {
    const { t, language } = useLanguage();
    const dir = useTextDir();
    const [ended, setEnded] = useState(false);
    const Back = language === "ar" ? ArrowRight : ArrowLeft;

    const goOn = () => {
        if (onNext) onNext();
        else setEnded(true);
    };

    if (ended || !set) {
        return (
            <div dir={dir} className="fixed inset-0 z-[60] flex flex-col">
                <CompareEnd used={used} decided={ended} onMore={onMore} onClose={onBack} />
            </div>
        );
    }
    return (
        <div dir={dir} data-testid="photo-set" className="mx-auto min-h-dvh max-w-xl space-y-5 px-4 pb-56 pt-3 md:min-h-0 md:pb-6">
            <header className="flex items-center gap-2">
                <button type="button" onClick={onBack} aria-label={t("photos.back")} className="-ms-2 grid h-12 w-12 shrink-0 place-items-center rounded-full text-foreground active:bg-foreground/5">
                    <Back className="h-6 w-6" aria-hidden />
                </button>
                <div className="min-w-0 flex-1">
                    <h1 className="text-2xl font-bold leading-tight text-foreground">{t(set.photos.length === 1 ? "photos.set.titleOne" : "photos.set.title")}</h1>
                    <p className="truncate text-sm text-[var(--foreground-muted)]">{product.name}</p>
                </div>
                {onNext && (
                    <button type="button" onClick={onNext} className="h-12 shrink-0 rounded-full bg-foreground/8 px-4 text-base font-bold text-foreground">
                        {t("photos.compare.later")}
                    </button>
                )}
            </header>
            <SetOpen
                key={set.id}
                set={set}
                edits={edits}
                onUsed={(urls) => {
                    onUsed(urls);
                    if (onNext) toast.success(t("photos.compare.used"), product.name);
                    goOn();
                }}
                onDropped={goOn}
            />
        </div>
    );
}
