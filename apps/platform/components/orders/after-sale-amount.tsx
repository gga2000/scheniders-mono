"use client";

import { useState, type KeyboardEvent } from "react";
import { Pencil } from "lucide-react";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { cn, formatIQD } from "@/lib/utils";
import { readTypedAmount } from "./order-window/order-window-total";

/** A typed amount that may be below zero ("-5,000", "−٥٠٠٠"); null when it is not a number. */
export function readSignedAmount(text: string): number | null {
    const trimmed = text.trim();
    const negative = /^[-−‐–]/.test(trimmed);
    const amount = readTypedAmount(negative ? trimmed.slice(1) : trimmed);
    if (amount === null) return null;
    return negative ? -amount : amount;
}

/** Keeps a typed amount inside what the database allows. */
export function clampAmount(value: number, min: number, max: number): number {
    return Math.min(Math.max(Math.round(value), min), Math.max(min, max));
}

/**
 * The amount of a refund or replacement, set by hand: press it, type, Enter
 * or leave the box. Kept between `min` and `max` (the same bounds the
 * database holds it to), so a refund never pays back more than was paid.
 * Escape puts it back untouched.
 */
export function AfterSaleAmount({
    value,
    min,
    max,
    onChange,
    tone,
    signed = false,
    className,
}: {
    value: number;
    min: number;
    max: number;
    onChange: (amount: number) => void;
    tone: "refund" | "replacement";
    /** Show the sign: a replacement can hand money back (below zero). */
    signed?: boolean;
    className?: string;
}) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const [draft, setDraft] = useState<string | null>(null);

    const take = () => {
        if (draft === null) return;
        const typed = readSignedAmount(draft);
        setDraft(null);
        if (typed === null) return;
        const next = clampAmount(typed, min, max);
        if (next !== value) onChange(next);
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

    const ring = tone === "refund"
        ? "border-rose-500 bg-rose-50 ring-rose-500/15 dark:bg-rose-500/10"
        : "border-violet-500 bg-violet-50 ring-violet-500/15 dark:bg-violet-500/10";
    const size = "text-[22px] font-extrabold tracking-tight tabular-nums text-foreground";

    return (
        <div className={cn("flex shrink-0 flex-col items-end gap-1", className)}>
            {draft !== null ? (
                <input
                    autoFocus
                    dir="ltr"
                    inputMode="decimal"
                    value={draft}
                    aria-label={t("afterSaleAmount.edit")}
                    onChange={(e) => setDraft(e.target.value)}
                    onFocus={(e) => e.currentTarget.select()}
                    onBlur={take}
                    onKeyDown={onKeyDown}
                    data-after-sale-amount-input=""
                    className={cn(
                        size,
                        "h-11 w-[170px] rounded-xl border-2 px-3 text-right shadow-none outline-none ring-4 focus:shadow-none! focus-visible:outline-none!",
                        ring,
                    )}
                />
            ) : (
                <button
                    type="button"
                    onClick={() => setDraft(String(value))}
                    title={t("afterSaleAmount.hint")}
                    data-after-sale-amount=""
                    className={cn("inline-flex h-11 items-center gap-2 rounded-xl border-2 px-3 transition-colors ring-4", ring)}
                >
                    <Pencil aria-hidden="true" className="h-4 w-4 text-muted-foreground" />
                    <span className={size}>{signed && value > 0 ? `+${formatIQD(value)}` : formatIQD(value)}</span>
                </button>
            )}
            <span className="text-[11.5px] text-muted tabular-nums">
                <bdi dir={dir}>{t("afterSaleAmount.range", { min: formatIQD(min), max: formatIQD(max) })}</bdi>
            </span>
        </div>
    );
}
