"use client";

import { IqdInput } from "./iqd-input";
import { DollarSign, TrendingUp, TrendingDown, Percent } from "lucide-react";
import type { ProductEditorFormData } from "@/hooks/use-product-editor";
import { useLanguage } from "@/hooks/use-language";
import { formatCount } from "@/lib/utils";

interface ProductPricingSectionProps {
    formData: ProductEditorFormData;
    updateField: <K extends keyof ProductEditorFormData>(field: K, value: ProductEditorFormData[K]) => void;
    profitMargin: number | null;
    profitAmount: number | null;
    discountPercentage: number | null;
    /** Cost and margin are for admins only (products.manage). */
    showCost?: boolean;
    /** Inside another card (the editor's daily block): no box and no heading of its own. */
    bare?: boolean;
}

export function ProductPricingSection({
    formData,
    updateField,
    profitMargin,
    profitAmount,
    discountPercentage,
    showCost = true,
    bare = false,
}: ProductPricingSectionProps) {
    const { t } = useLanguage();
    return (
        <div className={bare ? "space-y-4" : "bg-[var(--card-bg)] border border-[var(--card-border)] rounded-2xl p-6 space-y-5"}>
            {!bare && (
                <h2 className="text-sm font-semibold text-muted uppercase tracking-wider flex items-center gap-2">
                    <DollarSign className="w-4 h-4" />
                    {formData.is_supply ? t("products.ed.costPricing") : t("products.ed.pricing")}
                </h2>
            )}

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {!formData.is_supply && (
                    <>
                        {/* The setup guide lights this field alone, not the whole box; self-start
                            keeps the light as tall as the field, not the grid row (new-merchant test, 29 Nov). */}
                        <div data-guide="product-price" className="self-start">
                            <label htmlFor="product-price" className="block text-sm font-medium text-foreground mb-2">
                                {t("products.ed.price")} <span className="text-rose-500">*</span>
                            </label>
                            <IqdInput
                                id="product-price"
                                value={formData.price || 0}
                                onChange={(v) => updateField("price", v)}
                                className="w-full px-4 py-3 bg-[var(--background)] border border-[var(--card-border)] rounded-xl text-foreground placeholder:text-[var(--foreground-muted)] focus:outline-none focus:ring-2 focus:ring-[var(--pastel-yellow)] transition-all"
                            />
                        </div>

                        <div>
                            <label htmlFor="product-compare-at" className="block text-sm font-medium text-foreground mb-2">
                                {t("products.ed.compareAt")}
                            </label>
                            <IqdInput
                                id="product-compare-at"
                                value={formData.compare_at_price || 0}
                                onChange={(v) => updateField("compare_at_price", v)}
                                className="w-full px-4 py-3 bg-[var(--background)] border border-[var(--card-border)] rounded-xl text-foreground placeholder:text-[var(--foreground-muted)] focus:outline-none focus:ring-2 focus:ring-[var(--pastel-yellow)] transition-all"
                            />
                            {/* Under the field, so the three price inputs line up. */}
                            <p className="mt-1.5 text-xs text-muted">{t("products.ed.compareAtHint")}</p>
                        </div>
                    </>
                )}

                {showCost && (
                <div>
                    <label htmlFor="product-cost" className="block text-sm font-medium text-foreground mb-2">
                        {t("products.ed.cost")}
                        {formData.is_supply && <span className="text-rose-500 ms-1">*</span>}
                    </label>
                    <IqdInput
                        id="product-cost"
                                value={formData.cost || 0}
                                onChange={(v) => updateField("cost", v)}
                                className="w-full px-4 py-3 bg-[var(--background)] border border-[var(--card-border)] rounded-xl text-foreground placeholder:text-[var(--foreground-muted)] focus:outline-none focus:ring-2 focus:ring-[var(--pastel-yellow)] transition-all"
                            />
                </div>
                )}
            </div>

            {/* Profit & Discount indicators */}
            {!formData.is_supply && ((showCost && profitMargin !== null) || discountPercentage !== null) && (
                <div className="flex flex-row items-center gap-2">
                    {showCost && profitMargin !== null && profitAmount !== null && (
                        profitAmount < 0 ? (
                            // Selling below cost loses money on every unit; say so in red.
                            <div className="inline-flex items-center gap-2 px-3 py-2 bg-rose-100 dark:bg-rose-950/40 rounded-xl">
                                <TrendingDown className="w-3.5 h-3.5 text-rose-700 dark:text-rose-300" />
                                <span className="text-sm font-bold text-rose-900 dark:text-rose-200">{profitMargin.toFixed(1)}%</span>
                                <span className="text-xs text-rose-700 dark:text-rose-300">{t("products.ed.lossPerUnit", { amount: formatCount(Math.abs(profitAmount)) })}</span>
                            </div>
                        ) : (
                            <div className="inline-flex items-center gap-2 px-3 py-2 bg-[var(--pastel-green)] rounded-xl">
                                <TrendingUp className="w-3.5 h-3.5 text-green-700 dark:text-green-300" />
                                <span className="text-sm font-bold text-green-900 dark:text-green-300">{profitMargin.toFixed(1)}%</span>
                                <span className="text-xs text-green-700 dark:text-green-300">{t("products.ed.perUnit", { amount: formatCount(profitAmount) })}</span>
                            </div>
                        )
                    )}
                    {discountPercentage !== null && (
                        <div className="inline-flex items-center gap-2 px-3 py-2 bg-[var(--pastel-pink)] rounded-xl">
                            <Percent className="w-3.5 h-3.5 text-rose-700 dark:text-rose-300" />
                            <span className="text-sm font-bold text-rose-900 dark:text-rose-300">{discountPercentage}%</span>
                            <span className="text-xs text-rose-700 dark:text-rose-300">
                                {t("products.ed.saveAmount", { amount: formatCount(formData.compare_at_price - formData.price) })}
                            </span>
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}
