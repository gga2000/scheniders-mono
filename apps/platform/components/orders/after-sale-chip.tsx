"use client";

import { RefreshCw, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { useLanguage } from "@/hooks/use-language";
import { useOrderStore } from "@/store/use-order-store";

interface AfterSaleChipProps {
    /** Returns and replacements in the list on screen. */
    count: number;
    countHidden: boolean;
    /** Whether «مؤكد» and the product chips count them («احسبها بالأرقام»). */
    counted: boolean;
    toggleCounted: () => void;
}

/**
 * «استرجاع وتبديل»: narrows the list to returns (RTN-) and replacements (RPL-)
 * on any status tab, and beside it the «احسبها بالأرقام» switch, which decides
 * whether the «مؤكد» chip and the product chips count them. The switch changes
 * numbers only, never the list. Per device (localStorage).
 */
export function AfterSaleChip({ count, countHidden, counted, toggleCounted }: AfterSaleChipProps) {
    const { t } = useLanguage();
    const on = useOrderStore((s) => s.filterAfterSale);
    const setOn = useOrderStore((s) => s.setFilterAfterSale);
    const empty = count === 0 && !on;

    return (
        <div className="flex items-center gap-1.5 shrink-0">
            <button
                type="button"
                data-chip="after-sale"
                data-chip-count={countHidden ? undefined : count}
                onClick={() => setOn(!on)}
                disabled={empty}
                aria-pressed={on}
                title={t("orders.filter.afterSaleTip")}
                className={cn(
                    "rounded-full whitespace-nowrap transition-all flex items-center gap-1.5 shrink-0 border px-3 py-1.5 text-xs font-medium",
                    empty
                        ? "bg-background text-muted-foreground/70 border-border/50 cursor-default"
                        : on
                        ? "bg-cyan-600 text-white border-cyan-600 shadow-sm dark:bg-cyan-400 dark:text-black dark:border-cyan-400"
                        : "bg-cyan-50 text-cyan-700 border-cyan-200 hover:bg-cyan-100 active:scale-95 dark:bg-cyan-400/15 dark:text-cyan-200 dark:border-cyan-400/30 dark:hover:bg-cyan-400/25",
                )}
            >
                <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{t("orders.filter.afterSale")}</span>
                {!countHidden && (
                    <span
                        data-badge="after-sale"
                        className={cn(
                            "px-1.5 py-0.5 rounded-full text-[11px] font-black min-w-[18px] text-center",
                            on ? "bg-white/25 text-current" : empty ? "bg-muted-foreground/15 text-muted-foreground" : "bg-cyan-200/60 text-cyan-800 dark:bg-cyan-400/20 dark:text-cyan-100",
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
                    title={t("orders.filter.afterSaleClear")}
                    aria-label={t("orders.filter.afterSaleClear")}
                    className="rounded-full shrink-0 border border-border/50 p-1.5 text-muted-foreground hover:text-rose-600 hover:border-rose-300 transition-all"
                >
                    <X className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
            )}
            <button
                type="button"
                role="switch"
                aria-checked={counted}
                data-switch="after-sale-counted"
                onClick={toggleCounted}
                title={t("orders.filter.afterSaleCountTip")}
                className="rounded-full whitespace-nowrap shrink-0 flex items-center gap-2 border border-dashed border-border px-3 py-1 text-xs font-medium text-muted-foreground hover:text-foreground hover:border-foreground/30 transition-all"
            >
                <span>{t("orders.filter.afterSaleCount")}</span>
                <span
                    aria-hidden="true"
                    dir="ltr"
                    className={cn(
                        "inline-flex h-[18px] w-8 items-center rounded-full p-[2px] transition-colors",
                        counted ? "bg-cyan-600 dark:bg-cyan-400" : "bg-stone-300 dark:bg-white/15",
                    )}
                >
                    <span
                        className={cn(
                            "block h-[14px] w-[14px] rounded-full bg-white shadow-[0_1px_2px_rgba(0,0,0,0.25)] transition-transform duration-200",
                            counted && "translate-x-[14px]",
                        )}
                    />
                </span>
            </button>
        </div>
    );
}
