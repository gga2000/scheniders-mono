"use client";

import { useLayoutEffect, useRef } from "react";
import type { ProductEditorFormData } from "@/hooks/use-product-editor";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { useBusinessTypes } from "@/hooks/use-tenant";
import { examplePlaceholder } from "@/lib/business-types";
import { VoiceMicButton } from "@/components/voice/voice-mic-button";
import { CategoryCombobox } from "@/components/products/category-combobox";
import { ProductMediaSection } from "./product-media-section";
import { ChangedDot, FieldError, boxFocus, invalidBox } from "./editor-card";

interface ProductMainCardProps {
    formData: ProductEditorFormData;
    updateField: <K extends keyof ProductEditorFormData>(field: K, value: ProductEditorFormData[K]) => void;
    productId?: string;
    /** The setup guide's first product: photo and name only. */
    guideFocus: boolean;
    readOnly: boolean;
    /** A save was refused for the name: its box turns red, with what to do under it, until a name is typed. */
    nameError?: string | null;
    /** Removed gallery photos wait for the save bar. */
    photoChanges?: React.ComponentProps<typeof ProductMediaSection>["photoChanges"];
    /** Opens the making of professional photos, where they are offered. */
    onProfessional?: () => void;
    /** Fields changed and not saved yet: each label gets a dot. */
    changed?: ReadonlySet<string>;
}

const box = `relative rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)] ${boxFocus} transition-[box-shadow,border-color]`;

/** The name in a box: big type that wraps and grows with the text, and never takes a new line. */
function NameBox({ value, onChange, placeholder, readOnly, error }: { value: string; onChange: (v: string) => void; placeholder: string; readOnly: boolean; error: string | null }) {
    const ref = useRef<HTMLTextAreaElement>(null);
    // Long names drop a size so they stay on two lines at most.
    const size = value.length > 40 ? "text-[20px]" : "text-[24px]";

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
        <>
        <div className={`${box} flex items-start gap-1 px-4 py-2.5 ${error ? invalidBox : ""}`}>
            <textarea
                ref={ref}
                id="product-name"
                aria-required
                aria-invalid={!!error || undefined}
                aria-describedby={error ? "product-name-error" : undefined}
                rows={1}
                dir="auto"
                value={value}
                // The name is one line: Enter does nothing and pasted line breaks become spaces.
                onKeyDown={(e) => {
                    if (e.key === "Enter") e.preventDefault();
                }}
                onChange={(e) => onChange(e.target.value.replace(/\s*\n\s*/g, " "))}
                placeholder={placeholder}
                className={`min-w-0 flex-1 resize-none overflow-hidden bg-transparent text-left ${size} leading-[1.3] font-bold text-foreground placeholder:text-[var(--foreground-muted)]/80 placeholder:font-normal outline-none!`}
            />
            {!readOnly && (
                <span className="relative mt-1 h-7 w-7 shrink-0">
                    <VoiceMicButton value={value} onValueChange={onChange} className="inset-0" />
                </span>
            )}
        </div>
        {error && <FieldError id="product-name-error" message={error} />}
        </>
    );
}

/**
 * The product as the customer meets it: the photo (260 px) with the other
 * photos in a column beside it, then the name with its category on the same
 * row, and the short line (Ali picked the two-column page, 8 Dec).
 */
export function ProductMainCard({ formData, updateField, productId, guideFocus, readOnly, nameError = null, photoChanges, onProfessional, changed }: ProductMainCardProps) {
    const { t, language } = useLanguage();
    const textDir = useTextDir();
    // A clothing shop sees a shirt as the example, never a perfume (B10).
    const businessTypes = useBusinessTypes();
    const sellable = !formData.is_supply;
    const showCategory = sellable && !guideFocus;

    return (
        <section id="section-daily" aria-label={t("products.ed.nav.basics")} className="scroll-mt-36">
            <fieldset disabled={readOnly} className="@container min-w-0 rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] p-[22px]">
                {/* Side by side, the text column runs as tall as the photo and the short line fills what is left. */}
                <div className="flex flex-col gap-5 @min-[620px]:flex-row">
                    <ProductMediaSection formData={formData} updateField={updateField} productId={productId} bare withGallery={!guideFocus} photoChanges={photoChanges} onProfessional={onProfessional} />

                    <div className="flex min-w-0 flex-1 flex-col">
                        <div className="mb-1.5 flex min-h-7 items-center justify-between gap-3">
                            <label htmlFor="product-name" dir={textDir} className="text-[13px] font-medium text-foreground">
                                {t("products.ed.name")} <span aria-hidden className="text-rose-500">*</span>
                                <ChangedDot on={changed?.has("name")} />
                            </label>
                            {showCategory && (
                                <div className="flex min-w-0 items-center gap-2">
                                    <label htmlFor="product-category" className="shrink-0 text-[13px] text-muted">
                                        {t("productEditor.category")}
                                        <ChangedDot on={changed?.has("category_id")} />
                                    </label>
                                    <CategoryCombobox
                                        id="product-category"
                                        size="chip"
                                        value={formData.category_id ?? null}
                                        onChange={(id) => updateField("category_id", id)}
                                        allowUncategorized
                                        allowCreate
                                    />
                                </div>
                            )}
                        </div>

                        {/* The setup guide lights this field alone, not the whole block. */}
                        <div data-guide="product-name">
                            <NameBox
                                value={formData.name}
                                onChange={(next) => updateField("name", next)}
                                placeholder={examplePlaceholder(businessTypes, "product_i18n", language, t("products.ed.namePh"))}
                                readOnly={readOnly}
                                error={nameError && !formData.name.trim() ? nameError : null}
                            />
                        </div>

                        {sellable && !guideFocus && (
                            <div className="mt-4 flex flex-1 flex-col">
                                <label htmlFor="product-short-description" dir={textDir} className="mb-1.5 block text-left text-[13px] font-medium text-foreground">
                                    {t("productEditor.short")} <span className="font-normal text-muted">{t("productEditor.shortHint")}</span>
                                    <ChangedDot on={changed?.has("short_description")} />
                                </label>
                                <div className={`${box} flex min-h-[92px] flex-1`}>
                                    <textarea
                                        id="product-short-description"
                                        dir="auto"
                                        rows={2}
                                        maxLength={200}
                                        value={formData.short_description}
                                        onChange={(e) => updateField("short_description", e.target.value)}
                                        placeholder={t("productEditor.shortPh")}
                                        className={`block w-full resize-none bg-transparent pt-2.5 pl-4 pr-11 text-left text-[15px] text-foreground placeholder:text-[var(--foreground-muted)] outline-none! ${formData.short_description.length > 160 ? "pb-7" : "pb-3"}`}
                                    />
                                    {!readOnly && (
                                        <VoiceMicButton
                                            value={formData.short_description}
                                            onValueChange={(next) => updateField("short_description", next)}
                                            maxLength={200}
                                            className="right-2.5 top-2.5"
                                        />
                                    )}
                                    {/* The count only near the end: a counter on every line read as a form to fill. */}
                                    {formData.short_description.length > 160 && (
                                        <span aria-hidden className="pointer-events-none absolute bottom-2 right-3 text-[13px] tabular-nums text-muted">
                                            {formData.short_description.length}/200
                                        </span>
                                    )}
                                </div>
                            </div>
                        )}
                    </div>
                </div>
            </fieldset>
        </section>
    );
}
