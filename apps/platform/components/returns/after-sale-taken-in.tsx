"use client";

import { useState } from "react";
import { Loader2, RotateCcw } from "lucide-react";
import { useLanguage } from "@/hooks/use-language";
import type { TakenInItem } from "@/hooks/use-after-sale-intake";
import { TAKEN_IN_DAYS, type IntakeCondition } from "@/lib/after-sale/intake";
import { formatOrderNamedDateTime } from "@/lib/order-format-utils";
import { orderItemLabel } from "@/lib/orders/item-label";
import { cn } from "@/lib/utils";
import { AfterSaleOrderLink } from "./after-sale-order-link";

const CHIP: Record<IntakeCondition, string> = {
    sealed: "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300",
    opened_usable: "bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300",
    damaged: "bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300",
    missing: "bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300",
};

/** Folded, the list holds the last few: a wrong tap is noticed right away. */
const SHOWN = 5;

/** The returned pieces taken in lately, newest first: where each went, who said so, and its own undo. */
export function AfterSaleTakenIn({ items, busyId, onUndo, onOpenOrder }: {
    items: readonly TakenInItem[];
    /** The line being saved right now; every button waits for it. */
    busyId: string | null;
    onUndo: (item: TakenInItem) => void;
    onOpenOrder?: (orderId: string) => void;
}) {
    const { t, language } = useLanguage();
    const [all, setAll] = useState(false);
    if (items.length === 0) return null;
    const shown = all ? items : items.slice(0, SHOWN);

    return (
        <section aria-labelledby="intake-taken-in">
            <h3 id="intake-taken-in" className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">
                {t("intake.takenIn", { count: items.length, days: TAKEN_IN_DAYS })}
            </h3>
            <ul className="divide-y divide-(--card-border) rounded-xl border border-(--card-border)">
                {shown.map((item) => (
                    <li key={item.id} data-taken-in={item.id} className="flex items-center gap-3 px-3 py-2">
                        <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-medium text-foreground">
                                {orderItemLabel(item)} <span className="text-muted">× {item.qty}</span>
                            </p>
                            <p className="flex flex-wrap items-center gap-x-2 text-xs text-muted">
                                <AfterSaleOrderLink child={item.child} onOpenOrder={onOpenOrder} />
                                <span>{item.child.customer_name}</span>
                                <span className="tabular-nums">{formatOrderNamedDateTime(item.settled_at, language)}</span>
                                {item.received_by && <span>{item.received_by}</span>}
                            </p>
                        </div>
                        <span className={cn("shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold", CHIP[item.condition])}>
                            {t(`intake.condition.${item.condition}`)}
                        </span>
                        <button
                            type="button"
                            disabled={busyId !== null}
                            onClick={() => onUndo(item)}
                            className="inline-flex h-8 shrink-0 items-center gap-1 rounded-full border border-(--card-border) px-3 text-xs font-semibold text-foreground transition-colors hover:bg-black/5 disabled:opacity-50 dark:hover:bg-white/5"
                        >
                            {busyId === item.id
                                ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                                : <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />}
                            {t("returnsPage.undo")}
                        </button>
                    </li>
                ))}
            </ul>
            {items.length > SHOWN && (
                <button
                    type="button"
                    onClick={() => setAll((shownAll) => !shownAll)}
                    aria-expanded={all}
                    className="mt-1.5 h-8 rounded-full px-3 text-xs font-semibold text-foreground hover:bg-black/5 dark:hover:bg-white/5"
                >
                    {all ? t("intake.takenIn.less") : t("intake.takenIn.all", { count: items.length })}
                </button>
            )}
        </section>
    );
}
