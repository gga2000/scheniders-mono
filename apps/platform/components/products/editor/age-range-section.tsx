"use client";

import { Baby } from "lucide-react";
import type { ProductEditorFormData } from "@/hooks/use-product-editor";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { parseWholeNumber } from "@/lib/utils";

interface AgeRangeSectionProps {
    formData: ProductEditorFormData;
    updateField: <K extends keyof ProductEditorFormData>(field: K, value: ProductEditorFormData[K]) => void;
    /** Inside a «خيارات أكثر» row: no box of its own (the row names it). */
    bare?: boolean;
}

const INPUT =
    "w-full px-4 py-3 bg-[var(--background)] border border-[var(--card-border)] rounded-xl text-foreground focus:outline-none focus:ring-2 focus:ring-[var(--pastel-yellow)] transition-all";

/**
 * «يناسب عمر»: the ages a product suits, in whole years (the Kids
 * template). The store's age slider keeps only products whose range
 * includes the chosen age, and the card shows «2–8 سنين». Empty by
 * default: a product without a range makes no age claim.
 */
export function AgeRangeSection({ formData, updateField, bare = false }: AgeRangeSectionProps) {
    const { t } = useLanguage();
    const textDir = useTextDir();
    const lo = formData.age_min_years;
    const hi = formData.age_max_years;
    const badRange = lo !== null && hi !== null && lo > hi;
    const year = (raw: string) => {
        const n = parseWholeNumber(raw);
        return n === null ? null : Math.min(18, Math.max(0, n));
    };

    return (
        <div className={bare ? "space-y-4" : "bg-[var(--card-bg)] border border-[var(--card-border)] rounded-2xl p-6 space-y-4"} data-age-range>
            <p className="text-sm font-semibold text-muted uppercase tracking-wider flex items-center gap-2">
                <Baby className="w-4 h-4" />
                {t("products.ed.ages")}
            </p>
            <div className="grid grid-cols-2 gap-4">
                <div>
                    <label htmlFor="product-age-min" className="block text-sm font-medium text-foreground mb-2">
                        {t("products.ed.ageMin")}
                    </label>
                    <input
                        id="product-age-min"
                        type="number"
                        inputMode="numeric"
                        min={0}
                        max={18}
                        value={lo ?? ""}
                        onChange={(e) => updateField("age_min_years", year(e.target.value))}
                        className={INPUT}
                    />
                </div>
                <div>
                    <label htmlFor="product-age-max" className="block text-sm font-medium text-foreground mb-2">
                        {t("products.ed.ageMax")}
                    </label>
                    <input
                        id="product-age-max"
                        type="number"
                        inputMode="numeric"
                        min={0}
                        max={18}
                        value={hi ?? ""}
                        onChange={(e) => updateField("age_max_years", year(e.target.value))}
                        className={INPUT}
                    />
                </div>
            </div>
            <p dir={textDir} role={badRange ? "status" : undefined} className={badRange ? "text-left text-xs text-destructive" : "text-left text-xs text-muted"}>
                {t(badRange ? "products.ed.ageBadRange" : "products.ed.agesHint")}
            </p>
        </div>
    );
}
