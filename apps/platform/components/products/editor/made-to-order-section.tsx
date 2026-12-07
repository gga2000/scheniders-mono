"use client";

import { Hammer } from "lucide-react";
import { Switch } from "@scheniders/ui/switch";
import type { ProductEditorFormData } from "@/hooks/use-product-editor";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { parseWholeNumber } from "@/lib/utils";

interface MadeToOrderSectionProps {
    formData: ProductEditorFormData;
    updateField: <K extends keyof ProductEditorFormData>(field: K, value: ProductEditorFormData[K]) => void;
    /** Inside a «خيارات أكثر» row: no box of its own (the row names it). */
    bare?: boolean;
}

const INPUT =
    "w-full px-4 py-3 bg-[var(--background)] border border-[var(--card-border)] rounded-xl text-foreground focus:outline-none focus:ring-2 focus:ring-[var(--pastel-yellow)] transition-all";

/**
 * «تنصنع حسب الطلب»: a piece made after the order (the Showroom template).
 * The store shows a «حسب الطلب» tag when on, and «تنصنع خلال 10 إلى 14 يوم»
 * only from the days set here. Off by default.
 */
export function MadeToOrderSection({ formData, updateField, bare = false }: MadeToOrderSectionProps) {
    const { t } = useLanguage();
    const textDir = useTextDir();
    const on = formData.made_to_order;
    const lo = formData.lead_days_min;
    const hi = formData.lead_days_max;
    const badRange = on && lo !== null && hi !== null && lo > hi;
    const missing = on && lo === null;
    const day = (raw: string) => {
        const n = parseWholeNumber(raw);
        return n === null ? null : Math.min(365, Math.max(1, n));
    };

    return (
        <div className={bare ? "space-y-4" : "bg-[var(--card-bg)] border border-[var(--card-border)] rounded-2xl p-6 space-y-4"} data-made-to-order>
            <div className="flex items-center justify-between gap-4">
                <label htmlFor="product-mto-toggle" className="text-sm font-semibold text-muted uppercase tracking-wider flex items-center gap-2">
                    <Hammer className="w-4 h-4" />
                    {t("products.ed.mto")}
                </label>
                <Switch id="product-mto-toggle" checked={on} onCheckedChange={(next) => updateField("made_to_order", next)} />
            </div>
            <p dir={textDir} className="text-left text-xs text-muted">
                {on ? t("products.ed.mtoOn") : t("products.ed.mtoOff")}
            </p>
            {on && (
                <div className="grid grid-cols-2 gap-4">
                    <div>
                        <label htmlFor="product-lead-min" className="block text-sm font-medium text-foreground mb-2">
                            {t("products.ed.leadMin")}
                        </label>
                        <input
                            id="product-lead-min"
                            type="number"
                            inputMode="numeric"
                            min={1}
                            max={365}
                            value={lo ?? ""}
                            onChange={(e) => updateField("lead_days_min", day(e.target.value))}
                            className={INPUT}
                        />
                    </div>
                    <div>
                        <label htmlFor="product-lead-max" className="block text-sm font-medium text-foreground mb-2">
                            {t("products.ed.leadMax")}
                        </label>
                        <input
                            id="product-lead-max"
                            type="number"
                            inputMode="numeric"
                            min={1}
                            max={365}
                            value={hi ?? ""}
                            onChange={(e) => updateField("lead_days_max", day(e.target.value))}
                            className={INPUT}
                        />
                    </div>
                </div>
            )}
            {(badRange || missing) && (
                <p dir={textDir} role="status" className="text-left text-xs text-destructive">
                    {t(badRange ? "products.ed.leadBadRange" : "products.ed.leadMissing")}
                </p>
            )}
        </div>
    );
}
