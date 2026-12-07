"use client";

import { Gift } from "lucide-react";
import { Switch } from "@scheniders/ui/switch";
import { GIFT_OCCASION_IDS, GIFT_OCCASION_LABELS } from "@scheniders/shared";
import type { ProductEditorFormData } from "@/hooks/use-product-editor";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { cn } from "@/lib/utils";

interface GiftFieldsSectionProps {
    formData: ProductEditorFormData;
    updateField: <K extends keyof ProductEditorFormData>(field: K, value: ProductEditorFormData[K]) => void;
    /** Inside a «خيارات أكثر» row: no box of its own (the row names it). */
    bare?: boolean;
}

/**
 * The Gifts template: which occasions this product fits (the store's
 * occasion tiles filter by these) and whether it is offered as an extra in
 * the gift flow. Nothing is ticked by default.
 */
export function GiftFieldsSection({ formData, updateField, bare = false }: GiftFieldsSectionProps) {
    const { t, language } = useLanguage();
    const textDir = useTextDir();
    const picked = new Set(formData.occasions);
    const toggle = (id: string) => {
        const next = new Set(picked);
        if (next.has(id)) next.delete(id);
        else next.add(id);
        updateField("occasions", GIFT_OCCASION_IDS.filter((x) => next.has(x)));
    };
    const lang = language === "ar" ? "ar" : "en";

    return (
        <div className={bare ? "space-y-4" : "bg-[var(--card-bg)] border border-[var(--card-border)] rounded-2xl p-6 space-y-4"} data-gift-fields>
            <p className="text-sm font-semibold text-muted uppercase tracking-wider flex items-center gap-2">
                <Gift className="w-4 h-4" />
                {t("products.ed.gift")}
            </p>
            <div>
                <p className="text-sm font-medium text-foreground mb-2">{t("products.ed.giftOccasions")}</p>
                <div className="flex flex-wrap gap-2" role="group" aria-label={t("products.ed.giftOccasions")}>
                    {GIFT_OCCASION_IDS.map((id) => {
                        const on = picked.has(id);
                        return (
                            <button
                                key={id}
                                type="button"
                                aria-pressed={on}
                                data-occasion={id}
                                onClick={() => toggle(id)}
                                className={cn(
                                    "min-h-9 rounded-full border px-3 text-sm font-medium transition-colors",
                                    on
                                        ? "border-foreground bg-foreground text-background"
                                        : "border-[var(--card-border)] bg-[var(--background)] text-foreground",
                                )}
                            >
                                {GIFT_OCCASION_LABELS[id][lang]}
                            </button>
                        );
                    })}
                </div>
                <p dir={textDir} className="mt-2 text-left text-xs text-muted">
                    {t("products.ed.giftOccasionsHint")}
                </p>
            </div>
            <div className="flex items-center justify-between gap-4">
                <label htmlFor="product-gift-addon" className="text-sm font-medium text-foreground">
                    {t("products.ed.giftAddon")}
                </label>
                <Switch id="product-gift-addon" checked={formData.gift_addon} onCheckedChange={(next) => updateField("gift_addon", next)} />
            </div>
            <p dir={textDir} className="text-left text-xs text-muted">
                {t("products.ed.giftAddonHint")}
            </p>
        </div>
    );
}
