"use client";

import { Loader2 } from "lucide-react";
import { useState } from "react";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import type { PhotoEdits } from "@/hooks/use-photo-edits";
import { toast } from "@/hooks/use-toast";
import { PhotoEditRefused } from "@/lib/product-photos/edit-calls";
import { cn, formatIQD } from "@/lib/utils";
import { BottomSheet } from "./bottom-sheet";
import { DISPLAY } from "./display-font";
import { WalletShort } from "./wallet-short";

interface PackSheetProps {
    edits: Pick<PhotoEdits, "offer" | "buyPack">;
    onClose: () => void;
}

/** Photos bought before they are used, for less each: three packs, paid from the wallet with one tap. */
export function PackSheet({ edits: { offer, buyPack }, onClose }: PackSheetProps) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const [size, setSize] = useState(() => offer.packs[Math.floor(offer.packs.length / 2)]?.photos);
    const [buying, setBuying] = useState(false);
    const [short, setShort] = useState(false);
    const pack = offer.packs.find(({ photos }) => photos === size);

    const buy = async (photos: number) => {
        setBuying(true);
        setShort(false);
        try {
            await buyPack(photos);
            toast.success(t("photos.pack.bought", { count: photos }));
            onClose();
        } catch (error) {
            const why = error instanceof PhotoEditRefused ? error.code : null;
            if (why === "wallet") {
                setShort(true);
            } else {
                console.error("[product-photos] pack not bought", error);
                toast.error(t(why ? `photos.pro.refused.${why}` : "photos.pro.noAnswer"));
            }
        } finally {
            setBuying(false);
        }
    };

    return (
        <div dir={dir} className="fixed inset-0 z-[60] mb-0">
            <BottomSheet
                title={t("photos.pack.title")}
                intro={<p className="text-sm leading-relaxed text-[var(--foreground-muted)]">{t("photos.pack.intro")}</p>}
                closeLabel={t("photos.pro.close")}
                onClose={onClose}
                testId="pack-sheet"
            >
                <div role="radiogroup" aria-label={t("photos.pack.title")} className="grid grid-cols-3 gap-2.5">
                    {offer.packs.map(({ photos, priceIqd }) => {
                        const on = photos === size;
                        return (
                            <button
                                key={photos}
                                type="button"
                                role="radio"
                                aria-checked={on}
                                aria-label={`${photos} ${t("photos.pack.photos", { count: photos })}، ${formatIQD(priceIqd)}`}
                                disabled={buying}
                                onClick={() => {
                                    setSize(photos);
                                    setShort(false);
                                }}
                                className={cn("rounded-3xl px-1.5 py-4 text-center", on ? "bg-[#ffd29a] text-[#1d1715]" : "bg-[var(--card-bg)] text-foreground")}
                            >
                                <span className={cn(DISPLAY, "block text-[44px] leading-none tabular-nums")}>{photos}</span>
                                <span className="block text-sm font-medium">{t("photos.pack.photos", { count: photos })}</span>
                                <bdi className="mt-3 block text-base font-bold">{formatIQD(priceIqd)}</bdi>
                                <span className={cn("block text-[13px]", !on && "text-[var(--foreground-muted)]")}>{t("photos.pack.each", { fee: formatIQD(Math.round(priceIqd / photos)) })}</span>
                            </button>
                        );
                    })}
                </div>
                <p className="text-sm leading-relaxed text-[var(--foreground-muted)]">{t("photos.pack.rules", { clean: formatIQD(offer.feeIqd) })}</p>
                {short && <WalletShort />}
                {pack && (
                    <button type="button" disabled={buying} onClick={() => void buy(pack.photos)} className="flex h-14 w-full items-center justify-center gap-2 rounded-2xl bg-[#d91f36] text-lg font-bold text-white disabled:opacity-70">
                        {buying && <Loader2 className="h-5 w-5 animate-spin" aria-hidden />}
                        {t("photos.pack.buy", { fee: formatIQD(pack.priceIqd) })}
                    </button>
                )}
                <p className="text-center text-[13px] text-[var(--foreground-muted)]">{t("photos.pack.wallet")}</p>
            </BottomSheet>
        </div>
    );
}
