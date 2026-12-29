"use client";

import { ThumbImg } from "@scheniders/ui/thumb-img";
import { useLanguage } from "@/hooks/use-language";
import { cn } from "@/lib/utils";
import { CHOSEN } from "./pick-tick";

interface SidePhotosProps {
    /** The product's other photos, the merchant's own only. */
    photos: readonly string[];
    value: string | null;
    onChange: (url: string | null) => void;
}

/** A second photo that shows another side, so that an angle is not guessed. */
export function SidePhotos({ photos, value, onChange }: SidePhotosProps) {
    const { t } = useLanguage();
    if (photos.length === 0) return <p className="text-sm leading-relaxed text-[var(--foreground-muted)]">{t("photos.set.sideNone")}</p>;
    return (
        <section className="space-y-2.5">
            <p>
                <b className="block text-base text-foreground">{t("photos.set.side")}</b>
                <span className="block text-sm leading-relaxed text-[var(--foreground-muted)]">{t("photos.set.sideIntro")}</span>
            </p>
            <div className="-mx-4 flex gap-3.5 overflow-x-auto px-4 py-2 scrollbar-hide">
                {photos.map((url, place) => (
                    <button key={url} type="button" aria-pressed={url === value} aria-label={t("photos.set.sidePick", { number: place + 1 })} onClick={() => onChange(url === value ? null : url)} className={cn("h-16 w-16 shrink-0 overflow-hidden rounded-2xl", url === value && CHOSEN)}>
                        <ThumbImg src={url} size={64} alt="" className="h-full w-full object-cover" />
                    </button>
                ))}
            </div>
        </section>
    );
}
