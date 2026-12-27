"use client";

import { Loader2, WandSparkles } from "lucide-react";
import { useState } from "react";
import { ThumbImg } from "@scheniders/ui/thumb-img";
import { useLanguage } from "@/hooks/use-language";
import { PHOTO_FIXES, type PhotoFix } from "@/lib/product-photos/edits";
import type { SetPhoto } from "@/lib/product-photos/photo-sets";
import { BottomSheet } from "./bottom-sheet";
import { FixChips } from "./fix-chips";

interface FixSheetProps {
    /** The new photo that is not right, and the merchant's own. */
    photo: SetPhoto & { url: string };
    original: string;
    busy: boolean;
    onMake: (fix: PhotoFix | null) => void;
    onClose: () => void;
}

/** A photo of a set once more, with what was wrong with it. */
export function FixSheet({ photo, original, busy, onMake, onClose }: FixSheetProps) {
    const { t } = useLanguage();
    const [fix, setFix] = useState<PhotoFix | null>(null);
    return (
        <BottomSheet title={t("photos.set.again")} intro={<p className="text-sm leading-relaxed text-[var(--foreground-muted)]">{t("photos.fix.free")}</p>} closeLabel={t("photos.pro.close")} onClose={onClose} testId="fix-sheet">
            <div className="grid grid-cols-2 gap-2.5">
                {[
                    { url: original, label: t("photos.compare.mine") },
                    { url: photo.url, label: t("photos.compare.new") },
                ].map(({ url, label }) => (
                    <span key={label} className="relative block overflow-hidden rounded-2xl">
                        <ThumbImg src={url} size={220} alt="" className="aspect-square w-full object-cover" />
                        <span className="absolute bottom-2 start-2 rounded-full bg-[#1d1715] px-2.5 py-0.5 text-[13px] font-bold text-white">{label}</span>
                    </span>
                ))}
            </div>
            <FixChips fixes={PHOTO_FIXES.filter((one) => one !== "place" || photo.look !== "clean")} value={fix} onChange={setFix} />
            <button type="button" disabled={busy} onClick={() => onMake(fix)} className="flex h-14 w-full items-center justify-center gap-2 rounded-2xl bg-[#d91f36] text-lg font-bold text-white disabled:opacity-70">
                {busy ? <Loader2 className="h-5 w-5 animate-spin" aria-hidden /> : <WandSparkles className="h-5 w-5" aria-hidden />}
                {t(busy ? "photos.pro.starting" : "photos.fix.do")}
            </button>
        </BottomSheet>
    );
}
