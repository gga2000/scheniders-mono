"use client";

import { Boxes } from "lucide-react";
import { Switch } from "@scheniders/ui/switch";
import type { ProductEditorFormData } from "@/hooks/use-product-editor";
import { CategoryCombobox } from "@/components/products/category-combobox";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { parseWholeNumber } from "@/lib/utils";

interface BoxFieldsSectionProps {
    formData: ProductEditorFormData;
    updateField: <K extends keyof ProductEditorFormData>(field: K, value: ProductEditorFormData[K]) => void;
    /** Inside a «خيارات أكثر» row: no box of its own (the row names it). */
    bare?: boolean;
}

/**
 * «علبة تعبّيها»: a product the shopper fills piece by piece on the store
 * (the Menu template's box builder). It sells at its own price; the pieces
 * are the products of the chosen category. Off by default, and saved as no
 * box unless both the count and the category are set.
 */
export function BoxFieldsSection({ formData, updateField, bare = false }: BoxFieldsSectionProps) {
    const { t } = useLanguage();
    const textDir = useTextDir();
    const on = formData.box_slots !== null;
    const incomplete = on && (!formData.box_category_id || !formData.box_slots);

    return (
        <div className={bare ? "space-y-4" : "bg-[var(--card-bg)] border border-[var(--card-border)] rounded-2xl p-6 space-y-4"} data-box-fields>
            <div className="flex items-center justify-between gap-4">
                <label htmlFor="product-box-toggle" className="text-sm font-semibold text-muted uppercase tracking-wider flex items-center gap-2">
                    <Boxes className="w-4 h-4" />
                    {t("products.ed.box")}
                </label>
                <Switch
                    id="product-box-toggle"
                    checked={on}
                    onCheckedChange={(next) => {
                        updateField("box_slots", next ? (formData.box_slots ?? 9) : null);
                        if (!next) updateField("box_category_id", null);
                    }}
                />
            </div>
            <p dir={textDir} className="text-left text-xs text-muted">
                {on ? t("products.ed.boxOn") : t("products.ed.boxOff")}
            </p>
            {on && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                        <label htmlFor="product-box-slots" className="block text-sm font-medium text-foreground mb-2">
                            {t("products.ed.boxSlots")}
                        </label>
                        <input
                            id="product-box-slots"
                            type="number"
                            inputMode="numeric"
                            min={1}
                            max={60}
                            value={formData.box_slots ?? ""}
                            onChange={(e) => {
                                const n = parseWholeNumber(e.target.value);
                                updateField("box_slots", n === null ? 0 : Math.min(60, Math.max(0, n)));
                            }}
                            className="w-full px-4 py-3 bg-[var(--background)] border border-[var(--card-border)] rounded-xl text-foreground focus:outline-none focus:ring-2 focus:ring-[var(--pastel-yellow)] transition-all"
                        />
                    </div>
                    <div>
                        <label htmlFor="product-box-category" className="block text-sm font-medium text-foreground mb-2">
                            {t("products.ed.boxCategory")}
                        </label>
                        <CategoryCombobox
                            id="product-box-category"
                            value={formData.box_category_id}
                            onChange={(id) => updateField("box_category_id", id)}
                            allowUncategorized={false}
                            allowCreate
                        />
                    </div>
                </div>
            )}
            {incomplete && (
                <p dir={textDir} role="status" className="text-left text-xs text-destructive">
                    {t("products.ed.boxIncomplete")}
                </p>
            )}
        </div>
    );
}
