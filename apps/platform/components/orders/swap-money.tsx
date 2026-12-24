"use client";

import { ArrowLeftRight } from "lucide-react";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import type { AfterSaleBlock, SwapMoney } from "@/lib/after-sale/state";
import { formatIQD } from "@/lib/utils";

/** Why the Refund and Replace buttons of a swapped piece are off. */
export const AFTER_SALE_BLOCK_TEXT: Record<AfterSaleBlock, string> = {
    "old-swap": "swapMoney.oldSwap",
    "split-swap": "swapMoney.splitSwap",
};

/** A swapped piece: what was paid at first, what the swap added, and the total. */
export function SwapMoneyLine({ swap, total }: { swap: SwapMoney; total: number }) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const text = swap.difference === 0
        ? t("swapMoney.same", { total: formatIQD(total) })
        : t(swap.difference > 0 ? "swapMoney.more" : "swapMoney.less", {
            first: formatIQD(swap.first),
            difference: formatIQD(Math.abs(swap.difference)),
            total: formatIQD(total),
        });
    return (
        <p data-swap-money="" className="mt-2 flex items-center gap-2 rounded-lg bg-violet-100 px-3 py-2 text-xs font-medium tabular-nums text-violet-900 dark:bg-violet-500/15 dark:text-violet-200">
            <ArrowLeftRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <bdi dir={dir}>{text}</bdi>
        </p>
    );
}
