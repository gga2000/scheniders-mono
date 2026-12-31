"use client";

import { Maximize2 } from "lucide-react";
import { useLanguage } from "@/hooks/use-language";
import type { HeardLeft } from "@/lib/wholesale/heard-list";
import { piecesText, type T } from "@/lib/wholesale/words";
import { cn } from "@/lib/utils";
import { DISPLAY, FILL_BUTTON } from "../../look";

export interface Heard {
    /** Lines that went on the list. */
    filled: number;
    left: HeardLeft[];
    /** The name that stood on the page. */
    shop: string;
    /** The address of the photo on this device. */
    photo: string | null;
}

function leftText(t: T, { said, why, pieces }: HeardLeft): string {
    if (why === "short") return t("wholesale.read.short", { said, pieces: piecesText(t, pieces) });
    return t(why === "gone" ? "wholesale.read.gone" : "wholesale.read.unknown", { said });
}

/** What the reader made of the list: how many lines, whose name was on it, what it left out, and the page itself to compare with. */
export function HeardNote({ heard, unsure, seen, onSee, onGoBack }: { heard: Heard; unsure: number; seen: boolean; onSee: () => void; onGoBack: () => void }) {
    const { t } = useLanguage();
    return (
        <section aria-label={t("wholesale.read.result")} className="grid gap-3 rounded-[18px] bg-[#1d1715] dark:bg-[#2b221d] p-3.5 text-white motion-safe:animate-fade-in lg:mr-4">
            <div className="flex items-center gap-3.5">
                {heard.photo && (
                    <button type="button" aria-pressed={seen} onClick={onSee} aria-label={t("wholesale.read.seePage")} className="relative size-16 shrink-0 overflow-hidden rounded-[12px] bg-white/10">
                        {/* eslint-disable-next-line @next/next/no-img-element -- a blob on this device: nothing for the image server */}
                        <img src={heard.photo} alt="" className="size-full object-cover" />
                        <span className="absolute bottom-1 end-1 grid size-6 place-items-center rounded-full bg-[#1d1715] dark:bg-[#2b221d]"><Maximize2 className="size-3" aria-hidden="true" /></span>
                    </button>
                )}
                <div className="min-w-0 flex-1 [&>p]:[unicode-bidi:plaintext]">
                    <p className={cn("text-xl font-bold leading-tight", DISPLAY)}>{t("wholesale.read.filled", { count: heard.filled })}</p>
                    <p className={cn("text-[15px] font-semibold", unsure ? "text-[#ffd29a]" : "text-white/75")}>{unsure ? t("wholesale.read.unsure", { count: unsure }) : t("wholesale.read.look")}</p>
                    {heard.shop && <p className="truncate text-[15px] font-medium text-white/75">{t("wholesale.read.shop", { name: heard.shop })}</p>}
                </div>
                <button type="button" onClick={onGoBack} className={cn(FILL_BUTTON, "bg-white/15 text-white hover:bg-white/25 dark:bg-white/15 dark:hover:bg-white/25")}>{t("wholesale.undo")}</button>
            </div>
            {heard.left.length > 0 && (
                <ul className="grid gap-1 border-t border-white/15 pt-2.5 text-[15px] font-semibold text-[#ffd29a]">
                    {heard.left.map((line, i) => <li key={`${i}:${line.said}`} className="[unicode-bidi:plaintext]">{leftText(t, line)}</li>)}
                </ul>
            )}
        </section>
    );
}
