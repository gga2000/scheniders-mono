"use client";

import { useState } from "react";
import { useLanguage } from "@/hooks/use-language";
import type { PhotoEdits } from "@/hooks/use-photo-edits";
import { usePlayApp } from "@/hooks/use-play-app";
import { formatIQD } from "@/lib/utils";
import { PackSheet } from "./pack-sheet";

/** What the shop has left to use, what its plan brings every month, and the way to buy more for less. */
export function PackCard({ edits }: { edits: Pick<PhotoEdits, "offer" | "buyPack"> }) {
    const { t } = useLanguage();
    const inPlayApp = usePlayApp();
    const [open, setOpen] = useState(false);
    const { packs, packLeft, planPhotos, freeLeft } = edits.offer;
    // The Play Store app shows what is left and sells nothing.
    const sells = packs.length > 0 && !inPlayApp;
    if (!sells && packLeft === 0 && planPhotos === 0) return null;

    const cheapest = Math.min(...packs.map(({ photos, priceIqd }) => priceIqd / photos));
    return (
        <section data-testid="pack-card" className="flex items-center gap-4 rounded-[28px] bg-[var(--card-bg)] p-5">
            <p className="min-w-0 flex-1 space-y-1">
                <b className="block text-lg leading-snug text-foreground">{t("photos.pack.left", { count: packLeft + freeLeft })}</b>
                {packLeft > 0 && freeLeft > 0 && <span className="block text-sm leading-relaxed text-[var(--foreground-muted)]">{t("photos.pack.parts", { free: freeLeft, pack: packLeft })}</span>}
                {planPhotos > 0 && !inPlayApp && <span className="block text-sm leading-relaxed text-[var(--foreground-muted)]">{t("photos.pack.plan", { count: planPhotos })}</span>}
                {planPhotos === 0 && packLeft === 0 && sells && <span className="block text-sm leading-relaxed text-[var(--foreground-muted)]">{t("photos.pack.from", { fee: formatIQD(cheapest) })}</span>}
            </p>
            {sells && (
                <button type="button" onClick={() => setOpen(true)} className="h-12 shrink-0 rounded-2xl bg-foreground px-5 text-base font-bold text-background">
                    {t("photos.pack.open")}
                </button>
            )}
            {open && <PackSheet edits={edits} onClose={() => setOpen(false)} />}
        </section>
    );
}
