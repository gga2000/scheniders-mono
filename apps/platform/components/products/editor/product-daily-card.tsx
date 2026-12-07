"use client";

import { useLayoutEffect, useRef } from "react";
import { Pencil } from "lucide-react";
import type { ProductEditorFormData } from "@/hooks/use-product-editor";
import { useLanguage } from "@/hooks/use-language";
import { useBusinessTypes } from "@/hooks/use-tenant";
import { examplePlaceholder } from "@/lib/business-types";
import { VoiceMicButton } from "@/components/voice/voice-mic-button";
import { CategoryCombobox } from "@/components/products/category-combobox";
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
    /** Tailwind classes that put the photo and the fields side by side once the page is wide enough. */
    columnsClass: string;
    readOnly: boolean;
}

/** The name as the page title: big type that wraps, grows with the text, and never takes a new line. */
function NameTitle({ value, onChange, placeholder, readOnly }: { value: string; onChange: (v: string) => void; placeholder: string; readOnly: boolean }) {
    const ref = useRef<HTMLTextAreaElement>(null);
    // Long names drop a size so they stay on two lines at most.
    const size = value.length > 60 ? "text-[22px]" : value.length > 34 ? "text-[28px]" : "text-[34px]";

    useLayoutEffect(() => {
        const el = ref.current;
        if (!el) return;
        const fit = () => {
            el.style.height = "auto";
            el.style.height = `${el.scrollHeight}px`;
        };
        fit();
        // A narrower column (the sidebar opening) rewraps the name without a keystroke.
        if (typeof ResizeObserver === "undefined") return;
        // Refit on the next frame: resizing inside the observer's own callback is a loop error.
        let frame = 0;
        const seen = new ResizeObserver(() => {
            cancelAnimationFrame(frame);
            frame = requestAnimationFrame(fit);
        });
        seen.observe(el);
        return () => {
            seen.disconnect();
            cancelAnimationFrame(frame);
        };
    }, [value, size]);

    return (
        <div className="group relative -ms-3 flex items-start gap-1 rounded-xl px-3 py-1 outline-2 outline-dashed outline-transparent hover:outline-[var(--card-border)] focus-within:outline-solid focus-within:outline-[var(--pastel-yellow)] transition-[outline-color]">
            <textarea
                ref={ref}
                id="product-name"
                rows={1}
                dir="auto"
                value={value}
                // The name is one line: Enter does nothing and pasted line breaks become spaces.
                onKeyDown={(e) => {
                    if (e.key === "Enter") e.preventDefault();
                }}
                onChange={(e) => onChange(e.target.value.replace(/\s*\n\s*/g, " "))}
                placeholder={placeholder}
                className={`min-w-0 flex-1 resize-none overflow-hidden bg-transparent text-left ${size} leading-[1.25] font-bold tracking-tight text-foreground placeholder:text-[var(--foreground-muted)]/55 placeholder:font-semibold focus:outline-none`}
            />
            {!readOnly && (
                <div className="flex shrink-0 items-center gap-0.5 pt-2.5">
                    <span className="relative h-7 w-7">
                        <VoiceMicButton value={value} onValueChange={onChange} className="inset-0" />
                    </span>
                    <Pencil aria-hidden className="h-4 w-4 text-muted opacity-50 group-hover:opacity-100 group-focus-within:hidden" />
                </div>
            )}
        </div>
    );
}

/**
 * What a merchant changes on an ordinary day, set like a product sheet on the
 * page itself: the photo large on the left; category, name as the title,
 * price as a price tag and the shelf count on the right. Every product in
 * every shop uses photo, name and price (live count, 6 Dec).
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
    const showCategory = !formData.is_supply && !guideFocus;

    return (
        <section id="section-daily" aria-label={t("products.ed.nav.basics")} className="scroll-mt-36">
            <fieldset disabled={readOnly} className={`min-w-0 grid grid-cols-1 gap-x-14 gap-y-8 ${columnsClass}`}>
                <ProductMediaSection
                    formData={formData}
                    updateField={updateField}
                    productId={productId}
                    bare
                    withGallery={!guideFocus}
                />

                <div className="min-w-0">
                    {showCategory && (
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 mb-3">
                            <label htmlFor="product-category" className="sr-only">
                                {t("products.ed.category")}
                            </label>
                            <div className="w-60 max-w-full">
                                <CategoryCombobox
                                    id="product-category"
                                    size="sm"
                                    value={formData.category_id ?? null}
                                    onChange={(id) => updateField("category_id", id)}
                                    allowUncategorized
                                    allowCreate
                                />
                            </div>
                            {formData.slug && (
                                <span dir="ltr" className="truncate text-[12.5px] text-muted">
                                    /products/{formData.slug}
                                </span>
                            )}
                        </div>
                    )}

                    {/* The setup guide lights this field alone, not the whole block. */}
                    <div data-guide="product-name">
                        <label htmlFor="product-name" className="sr-only">
                            {t("products.ed.name")}
                        </label>
                        <NameTitle
                            value={formData.name}
                            onChange={(next) => updateField("name", next)}
                            placeholder={examplePlaceholder(businessTypes, "product_i18n", language, t("products.ed.namePh"))}
                            readOnly={readOnly}
                        />
                    </div>

                    <div className="mt-7">
                        <ProductPricingSection
                            formData={formData}
                            updateField={updateField}
                            profitMargin={profitMargin}
                            profitAmount={profitAmount}
                            discountPercentage={discountPercentage}
                            showCost={showCost}
                            bare
                        />
                    </div>

                    {hasStock && (
                        <div className="mt-7 border-t border-[var(--card-border)] pt-6">
                            <ProductStockField formData={formData} updateField={updateField} reservedQuantity={reservedQuantity} />
                        </div>
                    )}
                </div>
            </fieldset>
        </section>
    );
}
