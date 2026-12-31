"use client";

import { Check } from "lucide-react";
import { DOZEN } from "@scheniders/shared/wholesale";
import { useLanguage } from "@/hooks/use-language";
import type { HeardMark } from "@/lib/wholesale/list-draft";
import { piecesText } from "@/lib/wholesale/words";
import { cn } from "@/lib/utils";
import { NOTE } from "../../look";

const ANSWER = "inline-flex min-h-11 items-center gap-1.5 rounded-[12px] bg-white px-3.5 text-[15px] font-bold text-[#1d1715] hover:bg-white/80 dark:bg-white/15 dark:text-white dark:hover:bg-white/25";

/** Under a row the reader is not sure of: the words it heard, what to look at, and the answer in one press. */
export function HeardMarkLine({ mark, name, qty, most, onPieces, onRight }: { mark: HeardMark; name: string; qty: number; most: number; onPieces: (pieces: number) => void; onRight: () => void }) {
    const { t } = useLanguage();
    // «4 ويفر»: dozens or pieces? Both stand ready.
    const ways = mark.why === "unit" && mark.count !== null ? [...new Set([mark.count * DOZEN, mark.count].map((n) => Math.max(1, Math.round(n))))].filter((pieces) => pieces <= most) : [];
    return (
        <div className={cn(NOTE, "flex basis-full flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-[14px] py-1.5 pl-4 pr-1.5")}>
            <p className="min-w-0 flex-1 basis-52 text-[15px] font-semibold [unicode-bidi:plaintext]">{t(`wholesale.read.mark.${mark.why}`, { said: mark.said })}</p>
            <span className="flex flex-wrap gap-1.5">
                {ways.length > 1
                    ? ways.map((pieces) => <button key={pieces} type="button" onClick={() => onPieces(pieces)} className={ANSWER}>{pieces === qty && <Check className="size-4" aria-hidden="true" />}{piecesText(t, pieces)}</button>)
                    : <button type="button" onClick={onRight} aria-label={t("wholesale.read.rightFor", { name })} className={ANSWER}><Check className="size-4" aria-hidden="true" />{t("wholesale.read.right")}</button>}
            </span>
        </div>
    );
}
