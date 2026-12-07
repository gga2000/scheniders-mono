"use client";

import { useRef } from "react";
import { Switch } from "@scheniders/ui/switch";
import type { ProductEditorFormData } from "@/hooks/use-product-editor";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { parseStorefrontStock } from "@/lib/storefront-stock";
import { shelfStock } from "./product-stock-field";

interface StorefrontStockFieldsProps {
    formData: ProductEditorFormData;
    updateField: <K extends keyof ProductEditorFormData>(field: K, value: ProductEditorFormData[K]) => void;
    reservedQuantity?: number;
}

/** What the store shows and sells: the sold-out switch and a custom stock number. */
export function StorefrontStockFields({ formData, updateField, reservedQuantity = 0 }: StorefrontStockFieldsProps) {
    const { t } = useLanguage();
    const textDir = useTextDir();
    const available = shelfStock(formData).stock - reservedQuantity;

    // On = the store shows formData.storefront_stock; off = it follows real stock (column null).
    // The number is remembered while off so flipping back restores it.
    const customOn = formData.storefront_stock != null;
    const lastCustom = useRef<number | null>(null);
    if (formData.storefront_stock != null) lastCustom.current = formData.storefront_stock;
    const setCustom = (on: boolean) => {
        updateField("storefront_stock", on ? (lastCustom.current ?? Math.max(0, available)) : null);
    };

    return (
        <div className="space-y-3">
            <div className="rounded-xl border border-[var(--card-border)] bg-[var(--background)] p-4 space-y-2">
                <div className="flex items-center justify-between gap-4">
                    <label htmlFor="storefront-sold-out-toggle" className="text-sm font-medium text-foreground">
                        {t("products.ed.storefrontSoldOut")}
                    </label>
                    <Switch
                        id="storefront-sold-out-toggle"
                        checked={formData.storefront_sold_out}
                        onCheckedChange={(on) => updateField("storefront_sold_out", on)}
                    />
                </div>
                <p dir={textDir} className="text-left text-xs text-muted">
                    {formData.storefront_sold_out ? t("products.ed.storefrontSoldOutOn") : t("products.ed.storefrontSoldOutOff")}
                </p>
            </div>

            <div className="rounded-xl border border-[var(--card-border)] bg-[var(--background)] p-4 space-y-3">
                <div className="flex items-center justify-between gap-4">
                    <label htmlFor="storefront-stock-toggle" className="text-sm font-medium text-foreground">
                        {t("products.ed.storefrontStockToggle")}
                    </label>
                    <Switch id="storefront-stock-toggle" checked={customOn} onCheckedChange={setCustom} />
                </div>
                {customOn ? (
                    <div className="space-y-2">
                        <label htmlFor="storefront-stock" className="block text-sm font-medium text-foreground">
                            {t("products.ed.storefrontStock")}
                        </label>
                        <input
                            id="storefront-stock"
                            type="number"
                            inputMode="numeric"
                            value={formData.storefront_stock ?? 0}
                            onChange={(e) => {
                                updateField("storefront_stock", parseStorefrontStock(e.target.value) ?? 0);
                            }}
                            min={0}
                            className="w-full px-4 py-3 bg-[var(--card-bg)] border border-[var(--card-border)] rounded-xl text-foreground focus:outline-none focus:ring-2 focus:ring-[var(--pastel-yellow)] transition-all"
                        />
                        <p dir={textDir} className="text-left text-xs text-muted">{t("products.ed.storefrontStockOn")}</p>
                    </div>
                ) : (
                    <p dir={textDir} className="text-left text-xs text-muted">
                        {t("products.ed.storefrontStockOff", { count: Math.max(0, available) })}
                    </p>
                )}
            </div>
        </div>
    );
}
