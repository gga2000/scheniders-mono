"use client";

import { X } from "lucide-react";
import type { OrdersNarrowing } from "@/hooks/use-orders-narrowing";
import { useLanguage } from "@/hooks/use-language";

export function dropAll(narrowing: OrdersNarrowing[]): void {
    for (const { clear } of narrowing) clear();
}

interface OrdersNarrowingPillsProps {
    narrowing: OrdersNarrowing[];
    /** How many orders are left; null while that is not known. */
    listed: number | null;
}

/**
 * What the list is narrowed to and how many orders that leaves, over the list
 * itself: each pill drops its own. Nothing while the list is whole; when it
 * leaves none, the page under it says so and offers to drop them all.
 */
export function OrdersNarrowingPills({ narrowing, listed }: OrdersNarrowingPillsProps) {
    const { t } = useLanguage();
    if (narrowing.length === 0) return null;
    return (
        <div data-testid="phone-orders-narrowing" className="flex flex-wrap items-center gap-2 px-4 pb-2">
            {listed !== null && listed > 0 && <span className="ps-1 text-[15px] font-extrabold text-foreground">{t("phone.orders.found", { count: listed })}</span>}
            {narrowing.map(({ id, label, clear }) => (
                <button
                    key={id}
                    type="button"
                    onClick={clear}
                    aria-label={t("phone.orders.drop", { name: label })}
                    className="flex h-10 max-w-full items-center gap-1.5 rounded-full border border-foreground/15 pe-3 ps-4 text-[14px] font-bold text-foreground active:bg-foreground/[0.06]"
                >
                    <span className="truncate">{label}</span>
                    <X className="h-4 w-4 shrink-0 text-[var(--foreground-muted)]" aria-hidden="true" />
                </button>
            ))}
            {narrowing.length > 1 && listed !== 0 && (
                <button
                    type="button"
                    onClick={() => dropAll(narrowing)}
                    className="h-10 rounded-full px-3 text-[14px] font-bold text-[var(--foreground-muted)] active:bg-foreground/[0.06]"
                >
                    {t("phone.orders.dropAll")}
                </button>
            )}
        </div>
    );
}
