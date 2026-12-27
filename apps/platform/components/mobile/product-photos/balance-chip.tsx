"use client";

import { Plus } from "lucide-react";
import { useState } from "react";
import { useLanguage } from "@/hooks/use-language";
import type { PhotoEdits } from "@/hooks/use-photo-edits";
import { usePlayApp } from "@/hooks/use-play-app";
import { PackSheet } from "./pack-sheet";

const CHIP = "flex h-11 items-center gap-2 rounded-full bg-[var(--card-bg)] px-4 text-[15px] font-bold text-foreground tabular-nums";

/** How many photos the shop has left to use, beside the title. A tap buys more. */
export function BalanceChip({ edits }: { edits: Pick<PhotoEdits, "offer" | "buyPack"> }) {
    const { t } = useLanguage();
    const inPlayApp = usePlayApp();
    const [open, setOpen] = useState(false);
    const { packs, packLeft, planPhotos, freeLeft, feeIqd } = edits.offer;
    if (feeIqd === 0) return null;

    const left = packLeft + freeLeft;
    const said = packLeft === 0 ? t("photos.balance.free", { count: left }) : t("photos.balance", { count: left });
    // The Play Store app shows what is left and sells nothing.
    if (packs.length === 0 || inPlayApp) return left > 0 || planPhotos > 0 ? <span data-testid="balance" className={CHIP}>{said}</span> : null;
    return (
        <>
            <button type="button" data-testid="balance" onClick={() => setOpen(true)} aria-label={`${said}، ${t("photos.balance.buy")}`} className={`${CHIP} pe-2.5 hover:bg-foreground/8`}>
                {said}
                <span className="grid h-6 w-6 place-items-center rounded-full bg-foreground text-background">
                    <Plus className="h-4 w-4" strokeWidth={3} aria-hidden />
                </span>
            </button>
            {open && <PackSheet edits={edits} onClose={() => setOpen(false)} />}
        </>
    );
}
