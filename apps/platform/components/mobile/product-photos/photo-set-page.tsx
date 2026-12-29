"use client";

import { useState } from "react";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import type { PhotoEdits } from "@/hooks/use-photo-edits";
import { toast } from "@/hooks/use-toast";
import type { PhotoSet } from "@/lib/product-photos/photo-sets";
import type { ShelfProduct } from "@/lib/product-photos/shelf";
import { CompareEnd } from "./compare-end";
import { PhotosHeader } from "./photos-header";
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
    const { t } = useLanguage();
    const dir = useTextDir();
    const [ended, setEnded] = useState(false);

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
        <div dir={dir} data-testid="photo-set" className="mx-auto min-h-dvh max-w-xl space-y-4 px-4 pb-48 pt-3 md:min-h-0 md:max-w-[1480px] md:pb-6 md:pt-4">
            <PhotosHeader title={t(set.ready === 0 ? "photos.make.started" : "photos.wall.choose")} under={product.name} onBack={onBack}>
                {onNext && (
                    <button type="button" onClick={onNext} className="h-11 rounded-full bg-[var(--card-bg)] px-4 text-[15px] font-bold text-foreground">
                        {t("photos.compare.later")}
                    </button>
                )}
            </PhotosHeader>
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
