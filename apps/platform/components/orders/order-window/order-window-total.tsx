"use client";

import { useState, type KeyboardEvent } from "react";
import { Pencil } from "lucide-react";
import { useLanguage } from "@/hooks/use-language";
import { cn, formatIQD } from "@/lib/utils";

/** A typed amount: Arabic or Persian digits and thousands commas allowed; null when it is not a number. */
export function readTypedAmount(text: string): number | null {
    const western = text
        .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
        .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
        .replace(/[,،٬\s]/g, "");
    if (western === "") return null;
    const n = Number(western);
    return Number.isFinite(n) && n >= 0 ? Math.round(n) : null;
}

/**
 * The big total of an order being written. Press it and type what the
 * customer pays; Enter or leaving the box hands it to `onTotal` (lower = a
 * discount, higher = the products cost more: lib/orders/order-total).
 * Escape puts it back untouched.
 */
export function OrderWindowTotal({ total, onTotal, className }: { total: number; onTotal: (wanted: number) => void; className?: string }) {
    const { t } = useLanguage();
    const [draft, setDraft] = useState<string | null>(null);

    const take = () => {
        if (draft === null) return;
        const typed = readTypedAmount(draft);
        setDraft(null);
        if (typed !== null && typed !== total) onTotal(typed);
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
