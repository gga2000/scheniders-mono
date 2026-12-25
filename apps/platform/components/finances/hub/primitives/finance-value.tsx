"use client";

import { cn } from "@/lib/utils";
import { useLanguage, useTextDir } from "@/hooks/use-language";

interface FinanceValueProps {
    value: number;
    currency?: "IQD" | "USD" | "none";
    abbreviate?: boolean;
    compact?: boolean;
    signed?: boolean;
    className?: string;
    decimals?: number;
}

export function formatFinance(
    value: number,
    opts: { currency?: "IQD" | "USD" | "none"; abbreviate?: boolean; signed?: boolean; decimals?: number } = {}
): { body: string; unit: string } {
    const { currency = "IQD", abbreviate = false, signed = false, decimals } = opts;
    const abs = Math.abs(value);
    const sign = value < 0 ? "-" : value > 0 && signed ? "+" : "";

    // "15K", not "15.0K": a rounded figure keeps only the decimals that say something.
    const short = (n: number, digits: number) => String(Number(n.toFixed(digits)));

    let body: string;
    if (abbreviate && abs >= 1_000_000) {
        body = `${sign}${short(abs / 1_000_000, abs >= 10_000_000 ? 1 : 2)}M`;
    } else if (abbreviate && abs >= 10_000) {
        body = `${sign}${short(abs / 1_000, abs >= 100_000 ? 0 : 1)}K`;
    } else {
        body = `${sign}${new Intl.NumberFormat("en-US", {
            minimumFractionDigits: decimals ?? 0,
            maximumFractionDigits: decimals ?? 0,
        }).format(abs)}`;
    }

    const unit = currency === "none" ? "" : currency;
    return { body, unit };
}

export function FinanceValue({
    value,
    currency = "IQD",
    abbreviate = false,
    compact = false,
    signed = false,
    className,
    decimals,
}: FinanceValueProps) {
    const { t } = useLanguage();
    const textDir = useTextDir();
    const { body, unit: code } = formatFinance(value, { currency, abbreviate, signed, decimals });
    // The dinar is written د.ع in Arabic; other currency codes stay as they are.
    const unit = code === "IQD" ? t("common.iqd") : code;

    return (
        // Isolated in the language's own direction, so the unit sits on the same side of the
        // number here as in every amount written by formatIQD.
        <bdi
            dir={textDir}
            className={cn(
                "tabular-nums",
                compact ? "font-semibold" : "font-bold",
                className
            )}
        >
            <bdi dir="ltr">{body}</bdi>
            {unit && (
                <span className={cn("ms-1 font-medium opacity-75 dark:opacity-100", compact ? "text-[max(11px,0.75em)]" : "text-[max(11px,0.6em)]")}>
                    {unit}
                </span>
            )}
        </bdi>
    );
}
