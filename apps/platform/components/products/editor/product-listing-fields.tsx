"use client";

import { Tag } from "lucide-react";
import type { ProductEditorFormData } from "@/hooks/use-product-editor";
import { useLanguage } from "@/hooks/use-language";
import { cn } from "@/lib/utils";

interface ProductListingFieldsProps {
    formData: ProductEditorFormData;
    updateField: <K extends keyof ProductEditorFormData>(field: K, value: ProductEditorFormData[K]) => void;
}

export const TAG_COLORS = [
    { color: "#22c55e", name: "Green" },
    { color: "#f97316", name: "Orange" },
    { color: "#3b82f6", name: "Blue" },
    { color: "#a855f7", name: "Purple" },
    { color: "#ec4899", name: "Pink" },
    { color: "#14b8a6", name: "Teal" },
    { color: "#eab308", name: "Yellow" },
    { color: "#ef4444", name: "Red" },
] as const;

/** Where the product sits in the store list, and the color of its tag. */
export function ProductListingFields({ formData, updateField }: ProductListingFieldsProps) {
    const { t } = useLanguage();
    return (
        <div className="space-y-4">
            <div>
                <label htmlFor="product-display-order" className="block text-sm font-medium text-foreground mb-2">
                    {t("products.ed.displayOrder")}
                    {/* A real space: a margin sits on the wrong side once Arabic text is reordered. */}
                    {" "}
                    <span className="text-xs text-muted">{t("products.ed.displayOrderHint")}</span>
                </label>
                <input
                    id="product-display-order"
                    type="number"
                    value={formData.display_order}
                    onChange={(e) => updateField("display_order", parseInt(e.target.value) || 0)}
                    placeholder="0"
                    className="w-40 px-4 py-2.5 bg-[var(--card-bg)] border border-[var(--card-border)] rounded-xl text-foreground placeholder:text-[var(--foreground-muted)] focus:outline-none focus:ring-2 focus:ring-[var(--pastel-yellow)] transition-all"
                />
            </div>

            <div>
                <p id="product-tag-color" className="block text-sm font-medium text-foreground mb-2">
                    <Tag className="w-3.5 h-3.5 inline me-1" />
                    {t("products.ed.tagColor")}
                </p>
                <div role="group" aria-labelledby="product-tag-color" className="flex flex-wrap gap-2">
                    {TAG_COLORS.map((preset) => (
                        <button
                            key={preset.color}
                            type="button"
                            onClick={() => updateField("tag_color", preset.color)}
                            className={cn(
                                "w-8 h-8 rounded-lg border-2 transition-all",
                                formData.tag_color === preset.color ? "border-foreground scale-110 shadow-lg" : "border-transparent hover:scale-105",
                            )}
                            style={{ backgroundColor: preset.color }}
                            title={preset.name}
                            aria-label={preset.name}
                            aria-pressed={formData.tag_color === preset.color}
                        />
                    ))}
                </div>
            </div>
        </div>
    );
}
