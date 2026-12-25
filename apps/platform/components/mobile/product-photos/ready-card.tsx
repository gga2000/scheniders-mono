"use client";

import { Loader2 } from "lucide-react";
import { ThumbImg } from "@scheniders/ui/thumb-img";
import { useLanguage } from "@/hooks/use-language";
import type { ToChoose } from "@/lib/product-photos/next-steps";
import { cn } from "@/lib/utils";
import { DISPLAY } from "./display-font";

/** How many of the new photos the gold card shows. */
const PEEK = 4;

interface ReadyCardProps {
    /** What waits for a choice, single photos and sets. */
    line: readonly ToChoose[];
    /** Photos still being made, those only asked for on this device too. */
    working: number;
    onChoose: () => void;
}

/** The one thing to do first on the photo page: finished photos to choose from. Below it, what is still being made. */
export function ReadyCard({ line, working, onChoose }: ReadyCardProps) {
    const { t } = useLanguage();
    const products = new Set(line.map(({ productId }) => productId)).size;
    if (line.length + working === 0) return null;
    const making = working > 0 && (
        <>
            <Loader2 className="h-5 w-5 shrink-0 animate-spin" aria-hidden />
            {t("photos.pro.working", { count: working })}
        </>
    );

    if (line.length === 0) {
        return (
            <p data-testid="ready-card" role="status" className="flex items-center gap-2.5 rounded-2xl bg-[var(--card-bg)] px-4 py-3 text-sm font-medium leading-relaxed text-foreground">
                {making}
            </p>
        );
    }
    return (
        <section data-testid="ready-card" className="rounded-[28px] bg-[#ffd29a] p-5 text-[#1d1715]">
            <div className="flex flex-wrap items-center gap-4">
                <p className="min-w-0 flex-1 space-y-1">
                    <b className={cn(DISPLAY, "block text-2xl leading-tight")}>{t("photos.next.ready", { count: products })}</b>
                    <span className="block text-base font-medium">{t("photos.next.readyIntro")}</span>
                </p>
                <span className="flex shrink-0">
                    {line.slice(0, PEEK).map(({ key, url }) => (
                        <ThumbImg key={key} src={url} size={64} alt="" className="-ms-6 h-16 w-16 rounded-2xl object-cover ring-[3px] ring-[#ffd29a] first:ms-0" />
                    ))}
                </span>
                <button type="button" onClick={onChoose} className="h-14 w-full rounded-2xl bg-[#1d1715] px-10 text-lg font-bold text-white md:w-auto">
                    {t("photos.next.start")}
                </button>
            </div>
            {making && <p className="mt-4 flex items-center gap-2 text-sm font-medium">{making}</p>}
        </section>
    );
}
