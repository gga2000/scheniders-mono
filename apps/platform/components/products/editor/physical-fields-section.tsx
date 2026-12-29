"use client";

import type { ProductEditorFormData } from "@/hooks/use-product-editor";
import { useLanguage } from "@/hooks/use-language";
import { fieldLabel } from "./editor-card";
import { NumberBox } from "./number-box";
import { SizeFields } from "./size-fields";

interface PhysicalFieldsSectionProps {
    formData: ProductEditorFormData;
    updateField: <K extends keyof ProductEditorFormData>(field: K, value: ProductEditorFormData[K]) => void;
    /** False where the size has its own part on the page. */
    withSize?: boolean;
}

export function PhysicalFieldsSection({ formData, updateField, withSize = true }: PhysicalFieldsSectionProps) {
    const { t } = useLanguage();
    return (
        <div className="space-y-5">
            <div>
                <label htmlFor="product-weight" className={fieldLabel}>
                    {t("products.ed.weight")}
                </label>
                <NumberBox id="product-weight" label={t("products.ed.weight")} value={formData.weight} onChange={(n) => updateField("weight", n)} min={0} max={10_000_000} unit={t("products.ed.gram")} className="w-40" />
            </div>
            {withSize && <SizeFields formData={formData} updateField={updateField} />}
        </div>
    );
}
