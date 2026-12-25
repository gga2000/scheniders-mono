"use client";

import { DrawnTick } from "@scheniders/ui/drawn-tick";
import { useLanguage } from "@/hooks/use-language";
import type { PriceListSaveState } from "./use-price-list-drafts";

/** Says the list is kept, so nobody looks for a save button. */
export function SaveNote({ state, onRetry }: { state: PriceListSaveState; onRetry: () => void }) {
    const { t } = useLanguage();
    if (state === "rest") return null;
    if (state === "elsewhere") return <span role="alert" className="text-[13px] font-semibold text-[#8a5a0a] dark:text-[#ffd29a]">{t("priceList.elsewhere")}</span>;
    if (state === "failed") {
        return (
            <span role="alert" className="flex items-center gap-2 text-[13px] font-semibold text-[#c02032] dark:text-[#ff8a94]">
                {t("priceList.saveFailed")}
                <button type="button" onClick={onRetry} className="underline underline-offset-4">{t("priceList.retry")}</button>
            </span>
        );
    }
    return (
        <span role="status" className="flex items-center gap-1.5 text-[13px] text-muted">
            {state === "saved" && <DrawnTick className="h-4 w-4 text-[#17803f] dark:text-[#7ddc9b]" />}
            {t(`priceList.${state}`)}
        </span>
    );
}
