"use client";

import { Boxes, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { useLanguage } from "@/hooks/use-language";
import { useOrderStore } from "@/store/use-order-store";
import { BIG_ORDER_PIECES } from "@/lib/orders/big-order";

interface BigOrderChipProps {
    /** Big orders in the list on screen. */
    count: number;
    countHidden: boolean;
}

/**
 * «طلب كبير» (many-item board, idea 4): narrows the list on any status tab to
 * orders of BIG_ORDER_PIECES pieces or more. Hidden while the list has none,
 * so a shop that sells one piece per order never sees it.
 */
export function BigOrderChip({ count, countHidden }: BigOrderChipProps) {
    const { t } = useLanguage();
    const on = useOrderStore((s) => s.filterBigOrders);
    const setOn = useOrderStore((s) => s.setFilterBigOrders);
    if (count === 0 && !on) return null;

    return (
        <div className="flex items-center gap-1.5 shrink-0">
            <button
                type="button"
                data-chip="big-order"
                data-chip-count={countHidden ? undefined : count}
                onClick={() => setOn(!on)}
                aria-pressed={on}
                title={t("manyItems.big.tip", { count: BIG_ORDER_PIECES })}
                className={cn(
                    "rounded-full whitespace-nowrap transition-all flex items-center gap-1.5 shrink-0 border px-3 py-1.5 text-xs font-medium",
                    on
                        ? "bg-violet-600 text-white border-violet-600 shadow-sm dark:bg-violet-400 dark:text-black dark:border-violet-400"
                        : "bg-violet-50 text-violet-700 border-violet-200 hover:bg-violet-100 active:scale-95 dark:bg-violet-400/15 dark:text-violet-200 dark:border-violet-400/30 dark:hover:bg-violet-400/25",
                )}
            >
                <Boxes className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{t("manyItems.big.chip")}</span>
                {!countHidden && (
                    <span
                        data-badge="big-order"
                        className={cn(
                            "px-1.5 py-0.5 rounded-full text-[11px] font-black min-w-[18px] text-center",
                            on ? "bg-white/25 text-current" : "bg-violet-200/60 text-violet-800 dark:bg-violet-400/20 dark:text-violet-100",
                        )}
                    >
                        {count}
                    </span>
                )}
            </button>
            {on && (
                <button
                    type="button"
                    onClick={() => setOn(false)}
                    title={t("manyItems.big.clear")}
                    aria-label={t("manyItems.big.clear")}
                    className="rounded-full shrink-0 border border-border/50 p-1.5 text-muted-foreground hover:text-rose-600 hover:border-rose-300 transition-all"
                >
                    <X className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
            )}
        </div>
    );
}
