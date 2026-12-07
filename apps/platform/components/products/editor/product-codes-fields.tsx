"use client";

import type { ProductEditorFormData } from "@/hooks/use-product-editor";
import { useLanguage } from "@/hooks/use-language";

interface ProductCodesFieldsProps {
    formData: ProductEditorFormData;
    updateField: <K extends keyof ProductEditorFormData>(field: K, value: ProductEditorFormData[K]) => void;
}

const inputClass =
    "w-full px-4 py-2.5 bg-[var(--card-bg)] border border-[var(--card-border)] rounded-xl text-foreground placeholder:text-[var(--foreground-muted)] focus:outline-none focus:ring-2 focus:ring-[var(--pastel-yellow)] transition-all";

/** The team's names for the product: the short name on orders and labels, and the SKU. */
export function ProductCodesFields({ formData, updateField }: ProductCodesFieldsProps) {
    const { t } = useLanguage();
    return (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
                <label htmlFor="product-short-name" className="block text-sm font-medium text-foreground mb-2">
                    {t("products.ed.shortName")}
                    {/* A real space: a margin sits on the wrong side once Arabic text is reordered. */}
                    {" "}
                    <span className="text-xs text-muted">{t("products.ed.internal")}</span>
                </label>
                <input
                    id="product-short-name"
                    type="text"
                    dir="auto"
                    value={formData.short_name}
                    onChange={(e) => updateField("short_name", e.target.value)}
                    placeholder={t("products.ed.shortNamePh")}
                    className={inputClass}
                />
            </div>
            <div>
                <label htmlFor="product-sku" className="block text-sm font-medium text-foreground mb-2">
                    SKU
                </label>
                <input
                    id="product-sku"
                    type="text"
                    value={formData.sku}
                    onChange={(e) => updateField("sku", e.target.value)}
                    placeholder={t("products.ed.skuPh")}
                    className={inputClass}
                />
            </div>
            <p className="sm:col-span-2 text-xs text-muted">{t("products.ed.shortNameHint")}</p>
        </div>
    );
}
