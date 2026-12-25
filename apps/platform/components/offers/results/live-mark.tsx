"use client";

import { useLanguage } from "@/hooks/use-language";
import type { ResultRow } from "@/lib/offers/offer-results";
import { cn } from "@/lib/utils";

/** Running, off or deleted. A code that may be used up says nothing (codeLive). */
export function LiveMark({ row }: { row: ResultRow }) {
    const { t } = useLanguage();
    if (row.kind === "code" && row.live === null) return null;
    const word = row.live === null ? "gone" : row.live ? "live" : "off";
    return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted">
            <span className={cn("h-2 w-2 rounded-full", row.live ? "bg-[#0E9F6E]" : "bg-[#B9B4AA]")} aria-hidden="true" />
            {t(`offers.res.${word}`)}
        </span>
    );
}
