"use client";

import { FileText, Maximize2 } from "lucide-react";
import { useLanguage } from "@/hooks/use-language";
import { cn } from "@/lib/utils";
import { DISPLAY, FILL_BUTTON } from "../../look";

/** The supplier's paper on this device, to look at beside the lines. */
export interface BillPaper {
    kind: "photo" | "pdf";
    url: string;
    lines: number;
    /** It was written in dirhams. */
    dirhams: boolean;
    /** It was in a money the app does not count in. */
    otherMoney: boolean;
}

const THUMB = "relative grid size-16 shrink-0 place-items-center overflow-hidden rounded-[12px] bg-white/10";

/** What the reader made of the paper: how many lines, how many to look at, and the paper itself. */
export function PaperNote({ paper, unsure, seen, onSee, onGoBack }: { paper: BillPaper; unsure: number; seen: boolean; onSee: () => void; onGoBack: () => void }) {
    const { t } = useLanguage();
    return (
        <section aria-label={t("wholesale.read.result")} className="flex flex-wrap items-center gap-3.5 rounded-[18px] bg-[#1d1715] p-3.5 text-white motion-safe:animate-fade-in dark:bg-[#2b221d]">
            {paper.kind === "photo" ? (
                <button type="button" aria-pressed={seen} onClick={onSee} aria-label={t("wholesale.readBill.see")} className={THUMB}>
                    {/* eslint-disable-next-line @next/next/no-img-element -- a blob on this device: nothing for the image server */}
                    <img src={paper.url} alt="" className="size-full object-cover" />
                    <span className="absolute bottom-1 end-1 grid size-6 place-items-center rounded-full bg-[#1d1715] dark:bg-[#2b221d]"><Maximize2 className="size-3" aria-hidden="true" /></span>
                </button>
            ) : <a href={paper.url} target="_blank" rel="noreferrer" aria-label={t("wholesale.readBill.see")} className={THUMB}><FileText className="size-7" aria-hidden="true" /></a>}
            <div className="min-w-0 flex-1 basis-40 [&>p]:[unicode-bidi:plaintext]">
                <p className={cn("text-xl font-bold leading-tight", DISPLAY)}>{t("wholesale.readBill.filled", { count: paper.lines })}</p>
                <p className={cn("text-[15px] font-semibold", unsure ? "text-[#ffd29a]" : "text-white/75")}>{unsure ? t("wholesale.read.unsure", { count: unsure }) : t("wholesale.readBill.look")}</p>
                {(paper.dirhams || paper.otherMoney) && <p className="text-[15px] font-semibold text-[#ffd29a]">{t(paper.dirhams ? "wholesale.readBill.dirhams" : "wholesale.readBill.otherMoney")}</p>}
            </div>
            <button type="button" onClick={onGoBack} className={cn(FILL_BUTTON, "bg-white/15 text-white hover:bg-white/25 dark:bg-white/15 dark:hover:bg-white/25")}>{t("wholesale.undo")}</button>
        </section>
    );
}
