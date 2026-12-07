"use client";

import type { ProductEditorFormData } from "@/hooks/use-product-editor";
import { useLanguage } from "@/hooks/use-language";
import { cn } from "@/lib/utils";

interface ProductKindFieldsProps {
    formData: ProductEditorFormData;
    updateField: <K extends keyof ProductEditorFormData>(field: K, value: ProductEditorFormData[K]) => void;
    /** Only cost viewers may tick or untick "supply" on an existing product. */
    canReclassifySupply: boolean;
    /** Recipe rows that use this supply (null while loading); while any do it cannot stop being a supply. */
    recipeUses: number | null;
}

const boxClass = "flex items-center gap-3 p-3 bg-[var(--card-bg)] border border-[var(--card-border)] rounded-xl";
const checkClass =
    "w-4 h-4 rounded border-2 border-[var(--muted)] text-[var(--pastel-yellow)] focus:ring-[var(--pastel-yellow)] focus:ring-offset-0 bg-transparent cursor-pointer disabled:cursor-not-allowed";

/** Internal supply (never sold) and add-on (sold, not counted from main stock). */
export function ProductKindFields({ formData, updateField, canReclassifySupply, recipeUses }: ProductKindFieldsProps) {
    const { t } = useLanguage();
    const lockedByRecipes = formData.is_supply && (recipeUses === null || recipeUses > 0);
    const canToggleSupply = canReclassifySupply && !lockedByRecipes;
    return (
        <div className="space-y-3">
            <label className={cn(boxClass, canToggleSupply ? "cursor-pointer" : "cursor-not-allowed opacity-70")}>
                <input
                    type="checkbox"
                    checked={formData.is_supply}
                    disabled={!canToggleSupply}
                    onChange={(e) => updateField("is_supply", e.target.checked)}
                    className={checkClass}
                />
                <div>
                    <p className="text-sm font-medium text-foreground">{t("products.ed.supply")}</p>
                    <p className="text-xs text-muted">
                        {!canReclassifySupply
                            ? t("products.ed.supplyLocked")
                            : lockedByRecipes && recipeUses !== null
                            ? t("products.ed.supplyInRecipes", { count: recipeUses })
                            : t("products.ed.supplyHint")}
                    </p>
                </div>
            </label>

            {/* Add-on is meaningless for a supply, which is never sold. */}
            {!formData.is_supply && (
                <label className={cn(boxClass, "cursor-pointer")}>
                    <input
                        type="checkbox"
                        checked={formData.is_filler}
                        onChange={(e) => updateField("is_filler", e.target.checked)}
                        className={checkClass}
                    />
                    <div>
                        <p className="text-sm font-medium text-foreground">{t("products.ed.filler")}</p>
                        <p className="text-xs text-muted">{t("products.ed.fillerHint")}</p>
                    </div>
                </label>
            )}
        </div>
    );
}
