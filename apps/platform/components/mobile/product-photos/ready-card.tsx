"use client";

import { Loader2 } from "lucide-react";
import { ThumbImg } from "@scheniders/ui/thumb-img";
import { useLanguage } from "@/hooks/use-language";
import type { ToChoose } from "@/lib/product-photos/next-steps";

/** How many of the new photos the gold line shows. */
const PEEK = 3;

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
    return (
        <div data-testid="ready-card" className="space-y-2">
            {line.length > 0 && (
                <button type="button" onClick={onChoose} className="flex w-full items-center gap-3 rounded-[24px] bg-[#ffd29a] p-2.5 text-start text-[#1d1715]">
                    <span className="flex shrink-0">
                        {line.slice(0, PEEK).map(({ key, url }) => (
                            <ThumbImg key={key} src={url} size={56} alt="" className="-ms-7 h-14 w-14 rounded-2xl object-cover ring-[3px] ring-[#ffd29a] first:ms-0" />
                        ))}
                    </span>
                    <b className="min-w-0 flex-1 text-[17px] leading-snug">{t("photos.next.ready", { count: products })}</b>
                    <span className="flex h-11 shrink-0 items-center rounded-2xl bg-[#1d1715] px-5 text-base font-bold text-white">{t("photos.next.start")}</span>
                </button>
            )}
            {working > 0 && (
                <p role="status" className="flex items-center gap-2 px-1 text-sm font-medium text-[var(--foreground-muted)]">
                    <Loader2 className="h-4 w-4 shrink-0 animate-spin" aria-hidden />
                    {t("photos.pro.working", { count: working })}
                </p>
            )}
        </div>
    );
}
