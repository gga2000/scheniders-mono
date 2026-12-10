"use client";

import { useState, type KeyboardEvent } from "react";
import { Pencil } from "lucide-react";
import { useLanguage } from "@/hooks/use-language";
import { cn, formatIQD } from "@/lib/utils";

/**
 * The discount that makes the order cost `wanted`: whatever the merchant takes
 * off the products. It never goes below nothing (a total above the full price
 * is not a discount) or above the products (delivery is not discounted).
 */
export function discountForTotal(wanted: number, subtotal: number, delivery: number): number {
    return Math.min(subtotal, Math.max(0, Math.round(subtotal + delivery - wanted)));
}

/**
 * The big total of an order being written. Press it and type the price the
 * customer pays; the difference from the full price becomes the discount
 * (as dinars off). Enter or leaving the box takes it, Escape puts it back.
 */
export function OrderWindowTotal({
    total,
    subtotal,
    delivery,
    onDiscount,
    className,
}: {
    total: number;
    subtotal: number;
    delivery: number;
    onDiscount: (amount: number) => void;
    className?: string;
}) {
    const { t } = useLanguage();
    const [draft, setDraft] = useState<string | null>(null);

    const take = () => {
        if (draft === null) return;
        const typed = Number(draft.replace(/[,\s]/g, "").replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660)));
        setDraft(null);
        if (draft.trim() === "" || !Number.isFinite(typed)) return;
        onDiscount(discountForTotal(typed, subtotal, delivery));
    };

    const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
        if (e.key === "Enter") {
            e.preventDefault();
            take();
        } else if (e.key === "Escape") {
            e.preventDefault();
            e.stopPropagation();
            setDraft(null);
        }
    };

    const size = "text-[26px] font-extrabold tracking-tight tabular-nums text-foreground";

    if (draft !== null) {
        return (
            <input
                autoFocus
                dir="ltr"
                inputMode="numeric"
                value={draft}
                aria-label={t("orderWindow.total.edit")}
                onChange={(e) => setDraft(e.target.value)}
                onFocus={(e) => e.currentTarget.select()}
                onBlur={take}
                onKeyDown={onKeyDown}
                data-order-total-input=""
                className={cn(
                    size,
                    "h-11 w-[170px] shrink-0 rounded-xl border-2 border-foreground bg-[var(--card-bg)] px-3 text-right shadow-none outline-none ring-4 ring-foreground/[0.08] focus:shadow-none! focus-visible:outline-none!",
                    className,
                )}
            />
        );
    }

    return (
        <button
            type="button"
            onClick={() => setDraft(String(total))}
            title={t("orderWindow.total.editHint")}
            data-order-total-edit=""
            className={cn(
                "group/total -mr-2 inline-flex shrink-0 items-center gap-2 rounded-xl px-2 py-0.5 transition-colors hover:bg-[var(--background)]",
                className,
            )}
        >
            <Pencil aria-hidden="true" className="h-4 w-4 text-muted-foreground opacity-60 transition-opacity group-hover/total:opacity-100" />
            <span className={size}>{formatIQD(total)}</span>
        </button>
    );
}
