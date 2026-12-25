"use client";

import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { HILL_TONES } from "@scheniders/ui/hill-chart";
import { useLanguage } from "@/hooks/use-language";
import { cn } from "@/lib/utils";

const LOOK = HILL_TONES.red;

/** Each part's own ridge. */
const RIDGES = {
    sleep: "M0,58 C60,30 110,26 170,44 S300,74 400,40",
    order: "M0,26 C80,22 150,34 220,52 S340,72 400,70",
    exits: "M0,66 C70,64 120,22 190,24 S290,66 400,62",
} as const;
export type StockPart = keyof typeof RIDGES;

interface StockFactCardProps {
    part: StockPart;
    icon: LucideIcon;
    title: string;
    /** The one number, already written; null while it loads. */
    value: string | null;
    unit: string | null;
    sub: string;
    /** The number never came: said here too, whatever part is open. */
    lost: boolean;
    active: boolean;
    onPick: () => void;
    lock?: ReactNode;
}

/** One part of the Stock tab as its one number. The open part stands on Fermi's hill; the others stay quiet. */
export function StockFactCard({ part, icon: Icon, title, value, unit, sub, lost, active, onPick, lock }: StockFactCardProps) {
    const { t, language } = useLanguage();
    const ridge = RIDGES[part];
    return (
        <button
            type="button"
            role="tab"
            aria-selected={active}
            aria-controls="stock-part"
            onClick={onPick}
            data-testid={`stock-fact-${part}`}
            style={active ? { background: LOOK.sky, color: LOOK.ink } : undefined}
            className={cn(
                "relative flex h-[188px] flex-col items-start overflow-hidden rounded-[28px] px-6 pt-5 text-left transition-colors",
                // An inset line, not a border: the text keeps its place when a card opens.
                !active && "bg-[var(--card-bg)] text-foreground shadow-[inset_0_0_0_1px_var(--card-border)] hover:shadow-[inset_0_0_0_1px_var(--ink)] dark:hover:shadow-[inset_0_0_0_1px_rgb(255_255_255/0.5)]",
            )}
        >
            <span className="flex items-center gap-2 text-base font-bold">
                <Icon className="h-5 w-5 shrink-0" aria-hidden />
                {title}
                {lock}
            </span>
            <span className="mt-3 flex min-h-[44px] items-end gap-2 whitespace-nowrap">
                {lost ? (
                    <span className="text-[46px] font-bold leading-[0.85]">–</span>
                ) : value === null ? (
                    <span className="h-10 w-32 animate-pulse rounded-xl bg-current opacity-10" />
                ) : (
                    // The number before its unit, the way each language reads.
                    <span dir={language === "ar" ? "rtl" : "ltr"} className="flex items-end gap-2">
                        <span className="text-[46px] font-bold leading-[0.85] tabular-nums [font-family:var(--font-fermi-digits),inherit]">{value}</span>
                        {unit && <span className="text-base font-bold leading-none">{unit}</span>}
                    </span>
                )}
            </span>
            <span dir="auto" className={cn("mt-3 text-left text-sm font-semibold", !active && "text-muted")}>
                {lost ? t("stockTab.failed") : sub}
            </span>
            {active && (
                <svg viewBox="0 0 400 84" preserveAspectRatio="none" className="absolute inset-x-0 bottom-0 h-[52px] w-full" aria-hidden>
                    <path d={`${ridge} V84 H0 Z`} fill={LOOK.hill} />
                    <path d={ridge} fill="none" stroke={LOOK.line} strokeWidth="2.5" vectorEffect="non-scaling-stroke" />
                </svg>
            )}
        </button>
    );
}
