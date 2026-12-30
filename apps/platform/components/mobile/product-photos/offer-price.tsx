"use client";

import { useLanguage } from "@/hooks/use-language";
import { formatCount, formatIQD, typedWhole } from "@/lib/utils";

interface OfferPriceProps {
    /** What they cost one by one. */
    apart: number;
    value: number;
    onChange: (price: number) => void;
}

/** What the shopper pays for all of them, for an offer the store does not have yet. */
export function OfferPrice({ apart, value, onChange }: OfferPriceProps) {
    const { t } = useLanguage();
    const saves = apart - value;
    return (
        <label className="block rounded-[24px] bg-[var(--card-bg)] p-4">
            <span className="block text-base font-bold text-foreground">{t("photos.offer.price")}</span>
            <span className="mt-2 flex items-center gap-3 rounded-2xl border border-foreground/20 bg-[var(--background)] px-4 focus-within:border-foreground/50">
                <input
                    inputMode="numeric"
                    autoComplete="off"
                    dir="ltr"
                    value={value === 0 ? "" : formatCount(value)}
                    aria-invalid={value <= 0 || saves < 0}
                    onChange={(event) => {
                        const typed = typedWhole(event.target.value);
                        if (typed !== null) onChange(typed);
                    }}
                    className="h-14 min-w-0 flex-1 bg-transparent text-right text-2xl font-bold tabular-nums text-foreground outline-none!"
                />
                <span className="shrink-0 text-base text-[var(--foreground-muted)]">{t("photos.offer.iqd")}</span>
            </span>
            <span className="mt-2 block text-sm leading-relaxed text-[var(--foreground-muted)]" aria-live="polite">
                {saves > 0 ? t("photos.offer.saves", { apart: formatIQD(apart), saves: formatIQD(saves) }) : saves === 0 ? t("photos.offer.noSaving") : t("photos.offer.tooHigh", { apart: formatIQD(apart) })}
            </span>
        </label>
    );
}
