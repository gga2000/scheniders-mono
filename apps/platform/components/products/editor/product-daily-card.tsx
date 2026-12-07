"use client";

import type { ProductEditorFormData } from "@/hooks/use-product-editor";
import { useLanguage } from "@/hooks/use-language";
import { useBusinessTypes } from "@/hooks/use-tenant";
import { examplePlaceholder } from "@/lib/business-types";
import { VoiceMicButton } from "@/components/voice/voice-mic-button";
import { CategoryCombobox } from "@/components/products/category-combobox";
import { ProductGallerySection } from "../product-gallery-section";
import { ProductMediaSection } from "./product-media-section";
import { ProductPricingSection } from "./product-pricing-section";
import { ProductStockField } from "./product-stock-field";

interface ProductDailyCardProps {
    formData: ProductEditorFormData;
    updateField: <K extends keyof ProductEditorFormData>(field: K, value: ProductEditorFormData[K]) => void;
    productId?: string;
    reservedQuantity?: number;
    profitMargin: number | null;
    profitAmount: number | null;
    discountPercentage: number | null;
    showCost: boolean;
    /** The setup guide's first product: name, photo, price and stock only. */
    guideFocus: boolean;
    /** Tailwind classes that put photos and fields side by side once the page is wide enough. */
    columnsClass: string;
    readOnly: boolean;
}

/**
 * What a merchant changes on an ordinary day, on one screen: photos on the
 * left; name, price, before-discount price, cost, stock and category on the
 * right. Every product in every shop uses photo, name and price (live count, 6 Dec).
 */
export function ProductDailyCard({
    formData,
    updateField,
    productId,
    reservedQuantity,
    profitMargin,
    profitAmount,
    discountPercentage,
    showCost,
    guideFocus,
    columnsClass,
    readOnly,
}: ProductDailyCardProps) {
    const { t, language } = useLanguage();
    // A clothing shop sees a shirt as the example, never a perfume (B10).
    const businessTypes = useBusinessTypes();
    const hasStock = formData.product_type !== "digital" && formData.product_type !== "service";

    return (
        <section id="section-daily" className="bg-[var(--card-bg)] border border-[var(--card-border)] rounded-2xl p-6">
            <fieldset disabled={readOnly} className={`min-w-0 grid grid-cols-1 gap-8 ${columnsClass}`}>
                <ProductMediaSection formData={formData} updateField={updateField} productId={productId} bare withGallery={false} />

                <div className="min-w-0 space-y-6">
                    {/* The setup guide lights this field alone, not the whole box. */}
                    <div data-guide="product-name">
                        <label htmlFor="product-name" className="block text-sm font-medium text-foreground mb-2">
                            {t("products.ed.name")} <span className="text-rose-500">*</span>
                        </label>
                        <div className="relative">
                            <input
                                id="product-name"
                                type="text"
                                dir="auto"
                                value={formData.name}
                                onChange={(e) => updateField("name", e.target.value)}
                                placeholder={examplePlaceholder(businessTypes, "product_i18n", language, t("products.ed.namePh"))}
                                className="w-full pl-4 pr-12 py-3 text-base font-medium bg-[var(--background)] border border-[var(--card-border)] rounded-xl text-foreground placeholder:text-[var(--foreground-muted)] focus:outline-none focus:ring-2 focus:ring-[var(--pastel-yellow)] transition-all"
                            />
                            {!readOnly && (
                                <VoiceMicButton
                                    value={formData.name}
                                    onValueChange={(next) => updateField("name", next)}
                                    className="right-2.5 top-1/2 -translate-y-1/2"
                                />
                            )}
                        </div>
                    </div>

                    <ProductPricingSection
                        formData={formData}
                        updateField={updateField}
                        profitMargin={profitMargin}
                        profitAmount={profitAmount}
                        discountPercentage={discountPercentage}
                        showCost={showCost}
                        bare
                    />

                    {hasStock && (
                        <ProductStockField formData={formData} updateField={updateField} reservedQuantity={reservedQuantity} />
                    )}

                    {!formData.is_supply && !guideFocus && (
                        <div>
                            <label htmlFor="product-category" className="block text-sm font-medium text-foreground mb-2">
                                {t("products.ed.category")}
                            </label>
                            <CategoryCombobox
                                id="product-category"
                                value={formData.category_id ?? null}
                                onChange={(id) => updateField("category_id", id)}
                                allowUncategorized
                                allowCreate
                            />
                        </div>
                    )}
                </div>

                {/* The gallery runs under both columns: in the photo column alone, nine
                    photos made it twice as tall as the fields beside it. */}
                {!formData.is_supply && productId && !guideFocus && (
                    <div className="col-span-full border-t border-[var(--card-border)] pt-6">
                        <ProductGallerySection productId={productId} />
                    </div>
                )}
            </fieldset>
        </section>
    );
}
