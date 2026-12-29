"use client";

import { Loader2, WandSparkles } from "lucide-react";
import { useState, type ReactNode } from "react";
import { usePhotoBackground } from "@/hooks/use-photo-background";
import { useLanguage } from "@/hooks/use-language";
import { BACKGROUND_COLOR, PHOTO_FIXES, type PhotoBackground, type PhotoEditOffer, type PhotoFix } from "@/lib/product-photos/edits";
import { BackgroundPicker } from "./background-picker";
import { BottomSheet } from "./bottom-sheet";
import { FixChips } from "./fix-chips";
import { ProCost } from "./pro-cost";

interface ProSheetProps {
    title: string;
    /** The photo it is about; it fills its box. */
    picture: ReactNode;
    offer: PhotoEditOffer;
    /** Photos that already wait for a choice: they may take the free places first. */
    open: number;
    /** The background chosen for this photo before. */
    chosen?: PhotoBackground;
    busy?: boolean;
    /** It is another try: what was wrong with the last one is asked. */
    again?: boolean;
    onMake: (background: PhotoBackground, fix: PhotoFix | null) => void;
    /** Where it was chosen already: not after all. */
    onUnmark?: () => void;
    onClose: () => void;
}

/** One photo, one background, one button. The photo stands on the background it will get. */
export function ProSheet({ title, picture, offer, open, chosen, busy = false, again = false, onMake, onUnmark, onClose }: ProSheetProps) {
    const { t } = useLanguage();
    const [lastTime, remember] = usePhotoBackground(offer.shopLook);
    const [background, setBackground] = useState(chosen ?? lastTime);
    const [fix, setFix] = useState<PhotoFix | null>(null);

    return (
        <BottomSheet title={title} closeLabel={t("photos.pro.close")} onClose={onClose} testId="pro-sheet">
            <div style={{ backgroundColor: BACKGROUND_COLOR[background] }} className="grid place-items-center rounded-3xl border border-black/5 py-5">
                <div className="aspect-square w-[44%] max-w-52 overflow-hidden rounded-2xl shadow-[0_14px_28px_-14px_rgba(29,23,21,0.55)]">{picture}</div>
            </div>
            {again && <FixChips fixes={PHOTO_FIXES.filter((one) => one !== "place")} value={fix} onChange={setFix} />}
            <BackgroundPicker value={background} onChange={setBackground} />
            <div className="space-y-2.5 pt-1">
                <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                        remember(background);
                        onMake(background, fix);
                    }}
                    className="flex h-14 w-full items-center justify-center gap-2 rounded-2xl bg-[#d91f36] text-lg font-bold text-white disabled:opacity-70"
                >
                    {busy ? <Loader2 className="h-5 w-5 animate-spin" aria-hidden /> : <WandSparkles className="h-5 w-5" aria-hidden />}
                    {t(busy ? "photos.pro.starting" : "photos.pro.do")}
                </button>
                {onUnmark && (
                    <button type="button" onClick={onUnmark} className="h-12 w-full rounded-2xl border border-foreground/20 text-base font-bold text-foreground active:bg-foreground/5">
                        {t("photos.pro.unmark")}
                    </button>
                )}
                <p className="text-center text-sm leading-relaxed text-[var(--foreground-muted)]">
                    {t("photos.pro.soon")}
                    <br />
                    <ProCost offer={offer} open={open} />
                </p>
            </div>
        </BottomSheet>
    );
}
