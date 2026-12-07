"use client";

import { IqdInput } from "./iqd-input";
import type { ProductEditorFormData } from "@/hooks/use-product-editor";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { formatCount } from "@/lib/utils";

interface ProductPricingSectionProps {
    formData: ProductEditorFormData;
    updateField: <K extends keyof ProductEditorFormData>(field: K, value: ProductEditorFormData[K]) => void;
    profitMargin: number | null;
    profitAmount: number | null;
    discountPercentage: number | null;
    /** Cost and margin are for admins only (products.manage). */
    showCost?: boolean;
    /** Inside another block (the editor's first screen): no box and no heading of its own. */
    bare?: boolean;
}

const label = "block text-[12.5px] font-medium text-muted mb-1";
// The selling price is the number a merchant checks most: set as big type on a
// solid line under the number and its unit, so it reads as a price tag and still looks typed into.
const bigLine =
    "inline-flex max-w-full items-baseline gap-2 border-b-2 border-foreground pb-0.5 focus-within:border-[var(--pastel-yellow)] transition-colors";
const bigField =
    "min-w-0 bg-transparent border-0 p-0 text-[44px] leading-tight font-bold tabular-nums text-foreground placeholder:text-[var(--foreground-muted)] focus:outline-none";
// Before-discount and cost sit beside it, quieter, on a dashed line that turns solid on hover.
const smallField =
    "max-w-full bg-transparent border-0 border-b border-dashed border-[var(--card-border)] hover:border-solid hover:border-[var(--foreground-muted)] rounded-none px-0 pb-0.5 text-2xl tabular-nums placeholder:text-[var(--foreground-muted)] focus:outline-none focus:border-solid focus:border-[var(--pastel-yellow)] transition-colors";

/** "You make 26,100 IQD a piece" with the amount in bold, whichever language puts it where. */
function Sentence({ text, strong }: { text: string; strong: string }) {
    const at = text.indexOf(strong);
    if (at < 0) return <>{text}</>;
    return (
        <>
            {text.slice(0, at)}
            <b className="font-semibold text-foreground">{strong}</b>
            {text.slice(at + strong.length)}
        </>
    );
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
    const textDir = useTextDir();
    const unit = <span className="text-lg text-muted">{t("products.ed.iqd")}</span>;
    const discounted = formData.compare_at_price > formData.price && formData.price > 0;

    const saves = discountPercentage !== null ? formatCount(formData.compare_at_price - formData.price) : null;
    const margin = showCost && profitMargin !== null && profitAmount !== null ? formatCount(Math.abs(profitAmount)) : null;

    const fields = (
        <div className="flex flex-wrap items-end gap-x-9 gap-y-4">
            {!formData.is_supply && (
                <>
                    {/* The setup guide lights this field alone, not the row (new-merchant test, 29 Nov). */}
                    <div data-guide="product-price" className="min-w-0">
                        <label htmlFor="product-price" className={label}>
                            {t("products.ed.price")} <span className="text-rose-500">*</span>
                        </label>
                        <div className={bigLine}>
                            <IqdInput
                                id="product-price"
                                autoWidth
                                value={formData.price || 0}
                                onChange={(v) => updateField("price", v)}
                                className={bigField}
                            />
                            {unit}
                        </div>
                    </div>

                    <div className="min-w-0 pb-1.5">
                        <label htmlFor="product-compare-at" className={label}>
                            {t("products.ed.compareAt")}
                        </label>
                        <IqdInput
                            id="product-compare-at"
                            autoWidth
                            value={formData.compare_at_price || 0}
                            onChange={(v) => updateField("compare_at_price", v)}
                            // Struck through like a shop tag while it is a real discount; plain while typing.
                            className={`${smallField} text-muted ${discounted ? "not-focus:line-through decoration-[1.5px]" : ""}`}
                        />
                    </div>
                </>
            )}

            {showCost && (
                <div className={formData.is_supply ? "min-w-0" : "min-w-0 pb-1.5"}>
                    <label htmlFor="product-cost" className={label}>
                        {t("products.ed.cost")}
                        {formData.is_supply && <span className="text-rose-500 ms-1">*</span>}
                    </label>
                    {formData.is_supply ? (
                        <div className={bigLine}>
                            <IqdInput id="product-cost" autoWidth value={formData.cost || 0} onChange={(v) => updateField("cost", v)} className={bigField} />
                            {unit}
                        </div>
                    ) : (
                        <IqdInput
                            id="product-cost"
                            autoWidth
                            value={formData.cost || 0}
                            onChange={(v) => updateField("cost", v)}
                            className={`${smallField} text-foreground`}
                        />
                    )}
                </div>
            )}
        </div>
    );

    // One plain sentence instead of coloured pills: what the shopper saves and what the shop makes.
    const sentence = !formData.is_supply && (saves !== null || margin !== null) && (
        <p dir={textDir} className="text-left text-[14.5px] text-muted tabular-nums">
            {saves !== null && (
                <span>
                    <Sentence text={t("products.ed.saveAmount", { amount: saves })} strong={saves} /> ({discountPercentage}%)
                </span>
            )}
            {saves !== null && margin !== null && <span aria-hidden> · </span>}
            {margin !== null && profitAmount !== null && profitMargin !== null && (
                profitAmount < 0 ? (
                    // Selling below cost loses money on every unit; say so in red.
                    <span className="text-rose-700 dark:text-rose-300">
                        {t("products.ed.lossPerUnit", { amount: margin })} ({profitMargin.toFixed(0)}%)
                    </span>
                ) : (
                    <span>
                        <Sentence text={t("products.ed.perUnit", { amount: margin })} strong={margin} /> ({profitMargin.toFixed(0)}%)
                    </span>
                )
            )}
        </p>
    );

    if (bare) {
        return (
            <div className="space-y-3">
                {fields}
                {sentence}
            </div>
        );
    }

    return (
        <div className="bg-[var(--card-bg)] border border-[var(--card-border)] rounded-2xl p-6 space-y-4">
            <h2 dir={textDir} className="text-left text-lg font-semibold text-foreground">
                {formData.is_supply ? t("products.ed.costPricing") : t("products.ed.pricing")}
            </h2>
            {fields}
            {sentence}
        </div>
    );
}
