"use client";

import { Minus, Plus } from "lucide-react";
import { useLanguage } from "@/hooks/use-language";
import { cn, parseWholeNumber } from "@/lib/utils";

interface QuantityStepperProps {
    value: number;
    onChange: (value: number) => void;
    label: string;
    small?: boolean;
}

const MOST = 99_999;

/** How many to buy: type it, or one less, one more. */
export function QuantityStepper({ value, onChange, label, small = false }: QuantityStepperProps) {
    const { t } = useLanguage();
    const set = (next: number) => onChange(Math.min(MOST, Math.max(0, next)));
    const button = cn("grid shrink-0 place-items-center text-foreground hover:bg-[var(--card-border)]/50 disabled:opacity-30", small ? "h-9 w-8" : "h-11 w-10");
    return (
        <span className="inline-flex items-center overflow-hidden rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)] focus-within:border-[var(--ink)] dark:focus-within:border-white/60">
            <button type="button" className={button} disabled={value <= 0} onClick={() => set(value - 1)} aria-label={t("stockTab.order.less")}>
                <Minus className="h-3.5 w-3.5" aria-hidden />
            </button>
            <input
                inputMode="numeric"
                value={value}
                onChange={(e) => set(parseWholeNumber(e.target.value) ?? 0)}
                onFocus={(e) => e.target.select()}
                aria-label={label}
                className={cn("bg-transparent text-center font-bold tabular-nums text-foreground outline-none", small ? "h-9 w-11 text-base" : "h-11 w-14 text-lg")}
            />
            <button type="button" className={button} onClick={() => set(value + 1)} aria-label={t("stockTab.order.more")}>
                <Plus className="h-3.5 w-3.5" aria-hidden />
            </button>
        </span>
    );
}
