"use client";

import { useId } from "react";
import { Plus, Trash2, TrendingDown } from "lucide-react";
import { OFFER_PRICE_STEP_IQD } from "@scheniders/shared";
import { useLanguage } from "@/hooks/use-language";
import { cn, formatCount } from "@/lib/utils";
import { fieldBox, invalidBox } from "./editor-card";
import { IqdInput } from "./iqd-input";

export interface TieredPriceFormData {
    min_quantity: number;
    max_quantity: number | null;
    price: number;
}

interface TieredPricingSectionProps {
    tiers: TieredPriceFormData[];
    onChange: (tiers: TieredPriceFormData[]) => void;
    basePrice: number;
}

function detectOverlaps(tiers: TieredPriceFormData[]): boolean {
    if (tiers.length < 2) return false;
    const sorted = [...tiers].sort((a, b) => a.min_quantity - b.min_quantity);
    for (let i = 1; i < sorted.length; i++) {
        const prev = sorted[i - 1];
        if (prev.max_quantity !== null && sorted[i].min_quantity <= prev.max_quantity) {
            return true;
        }
    }
    return false;
}

/** A first idea for the next price: a share of `price`, down to an amount that can be paid in notes. */
function cheaper(price: number, share: number): number {
    return Math.floor((price * share) / OFFER_PRICE_STEP_IQD) * OFFER_PRICE_STEP_IQD || Math.round(price * share);
}

const percentOff = (price: number, basePrice: number) => (basePrice > 0 && price > 0 && price < basePrice ? Math.round(((basePrice - price) / basePrice) * 100) : 0);

const INPUT = "w-full min-w-0 bg-transparent text-left text-[15px] tabular-nums text-foreground placeholder:text-[13px] placeholder:text-muted-foreground focus:outline-none";

interface AmountProps {
    label: string;
    value: number;
    onChange: (value: number) => void;
    invalid?: boolean;
    placeholder?: string;
}

function Amount({ label, value, onChange, invalid = false, placeholder }: AmountProps) {
    const id = useId();
    return (
        <div className="min-w-0 flex-1">
            <label htmlFor={id} className="mb-1.5 block text-[13px] text-muted">
                {label}
            </label>
            <div className={cn(fieldBox, invalid && invalidBox, "h-11 px-3")}>
                <IqdInput id={id} value={value} onChange={onChange} placeholder={placeholder} aria-invalid={invalid} className={INPUT} />
            </div>
        </div>
    );
}

/**
 * «سعر حسب الكمية»: a lower price a piece for whoever takes more. It stands in
 * the page's narrow column, so each price is a small sheet of its own: the
 * quantities on one line, the price under them. An empty «أكبر كمية» is no limit.
 */
export function TieredPricingSection({ tiers, onChange, basePrice }: TieredPricingSectionProps) {
    const { t } = useLanguage();
    const hasOverlap = detectOverlaps(tiers);

    const add = () => {
        const last = tiers.at(-1);
        // A break starts at 2: a 1-or-more tier would replace the price.
        if (!last) onChange([{ min_quantity: 2, max_quantity: null, price: cheaper(basePrice, 0.95) }]);
        else onChange([...tiers, { min_quantity: last.max_quantity !== null ? last.max_quantity + 1 : last.min_quantity + 10, max_quantity: null, price: cheaper(last.price, 0.9) }]);
    };
    const update = (index: number, change: Partial<TieredPriceFormData>) => onChange(tiers.map((tier, i) => (i === index ? { ...tier, ...change } : tier)));

    const bestPrice = tiers.length > 0 ? Math.min(...tiers.map((tier) => tier.price)) : null;
    const bestOff = bestPrice === null ? 0 : percentOff(bestPrice, basePrice);

    return (
        <div className="space-y-4">
            {tiers.length === 0 ? (
                <div className="border-2 border-dashed border-[var(--card-border)] rounded-xl p-6 flex flex-col items-center justify-center text-center gap-3">
                    <TrendingDown className="w-8 h-8 text-muted" />
                    <p className="text-sm text-muted">{t("products.ed.tier.empty")}</p>
                </div>
            ) : (
                <ul className="space-y-3">
                    {tiers.map((tier, index) => {
                        const off = percentOff(tier.price, basePrice);
                        return (
                            <li key={index} className="space-y-3 rounded-xl bg-[var(--background)] p-3">
                                <div className="flex gap-3">
                                    <Amount label={t("products.ed.tier.minQty")} value={tier.min_quantity} onChange={(n) => update(index, { min_quantity: n })} />
                                    <Amount
                                        label={t("products.ed.tier.maxQty")}
                                        value={tier.max_quantity ?? 0}
                                        onChange={(n) => update(index, { max_quantity: n || null })}
                                        invalid={tier.max_quantity !== null && tier.max_quantity < tier.min_quantity}
                                        placeholder={t("products.ed.tier.noLimit")}
                                    />
                                </div>
                                <div className="flex items-end gap-2">
                                    <Amount label={t("products.ed.tier.price")} value={tier.price} onChange={(price) => update(index, { price })} />
                                    <span className="flex h-11 items-center gap-1">
                                        {off > 0 && <span className="rounded-full bg-[var(--pastel-green)] px-2 py-0.5 text-xs font-medium tabular-nums text-green-800">{`-${off}%`}</span>}
                                        <button
                                            type="button"
                                            onClick={() => onChange(tiers.filter((_, i) => i !== index))}
                                            aria-label={t("products.ed.tier.remove")}
                                            title={t("products.ed.tier.remove")}
                                            className="flex h-9 w-9 items-center justify-center rounded-lg text-rose-500 transition-colors hover:bg-rose-50 dark:hover:bg-rose-500/15"
                                        >
                                            <Trash2 className="w-4 h-4" />
                                        </button>
                                    </span>
                                </div>
                            </li>
                        );
                    })}
                </ul>
            )}

            <button
                type="button"
                onClick={add}
                className="h-9 px-4 flex items-center gap-2 rounded-full border border-[var(--card-border)] bg-[var(--card-bg)] text-sm font-medium text-foreground hover:border-[var(--foreground-muted)] transition-colors disabled:opacity-50"
            >
                <Plus className="w-4 h-4" />
                {t("products.ed.tier.add")}
            </button>

            {hasOverlap && <p className="text-sm text-rose-600 font-medium dark:text-rose-300">{t("products.ed.tier.overlap")}</p>}

            {bestPrice !== null && (
                <p dir="auto" className="text-left text-sm text-muted">
                    {t("products.ed.tier.base", { price: formatCount(basePrice) })}
                    {" · "}
                    {t("products.ed.tier.best", { price: formatCount(bestPrice) })}
                    {bestOff > 0 && ` (${t("products.ed.tier.off", { pct: String(bestOff) })})`}
                </p>
            )}
        </div>
    );
}
