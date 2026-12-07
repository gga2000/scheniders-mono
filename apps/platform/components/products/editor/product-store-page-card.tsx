"use client";

import { useState } from "react";
import { ChevronDown } from "lucide-react";
import type { ProductEditorFormData } from "@/hooks/use-product-editor";
import { useLanguage } from "@/hooks/use-language";
import { VoiceMicButton } from "@/components/voice/voice-mic-button";
import { RichTextEditor } from "./rich-text-editor";
import { EditorChapter } from "./editor-chapter";

interface ProductStorePageCardProps {
    formData: ProductEditorFormData;
    updateField: <K extends keyof ProductEditorFormData>(field: K, value: ProductEditorFormData[K]) => void;
    readOnly: boolean;
}

/**
 * What the shopper reads, written once: the description (folded to a few
 * lines until it is opened or clicked into) and the short line on the card.
 */
export function ProductStorePageCard({ formData, updateField, readOnly }: ProductStorePageCardProps) {
    const { t } = useLanguage();
    // A new product starts open: there is nothing long to fold yet.
    const [descOpen, setDescOpen] = useState(() => formData.description.replace(/<[^>]*>/g, "").trim().length < 400);
    const title = formData.is_supply ? t("products.ed.description") : t("products.ed.storePage");

    return (
        <EditorChapter id="section-store-page" title={title} hint={formData.is_supply ? undefined : t("products.ed.storePageHint")}>
            <div className="space-y-5">
                {/* Outside the read-only fieldset: a viewer can still unfold the description to read it. */}
                <div>
                    <p id="product-description-label" className="block text-sm font-medium text-foreground mb-2">
                        {t("products.ed.description")}
                    </p>
                    {/* Folded, the box keeps its toolbar and first lines; a click inside opens it. */}
                    <div
                        className={descOpen ? undefined : "relative max-h-64 overflow-hidden rounded-xl"}
                        onFocusCapture={() => setDescOpen(true)}
                    >
                        <RichTextEditor
                            labelledBy="product-description-label"
                            value={formData.description}
                            onChange={(html) => updateField("description", html)}
                            placeholder={t("products.ed.descriptionPh")}
                            editable={!readOnly}
                        />
                        {!descOpen && (
                            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-[var(--card-bg)] to-transparent" />
                        )}
                    </div>
                    {!descOpen && (
                        <button
                            type="button"
                            onClick={() => setDescOpen(true)}
                            className="mt-2 inline-flex items-center gap-1.5 text-sm font-medium text-foreground hover:underline"
                        >
                            <ChevronDown className="w-4 h-4" />
                            {t("products.ed.descExpand")}
                        </button>
                    )}
                </div>

                <fieldset disabled={readOnly} className="min-w-0">
                    <div>
                        <label htmlFor="product-short-description" className="block text-sm font-medium text-foreground mb-2">
                            {t("products.ed.shortDescription")}
                            {" "}
                            <span className="text-xs text-muted">{t("products.ed.shortDescriptionHint")}</span>
                        </label>
                        <div className="relative">
                            <textarea
                                id="product-short-description"
                                dir="auto"
                                value={formData.short_description}
                                onChange={(e) => updateField("short_description", e.target.value)}
                                placeholder={t("products.ed.shortDescriptionPh")}
                                rows={2}
                                maxLength={200}
                                className="w-full pl-4 pr-12 py-3 bg-[var(--card-bg)] border border-[var(--card-border)] rounded-xl text-foreground placeholder:text-[var(--foreground-muted)] focus:outline-none focus:ring-2 focus:ring-[var(--pastel-yellow)] transition-all resize-none"
                            />
                            {!readOnly && (
                                <VoiceMicButton
                                    value={formData.short_description}
                                    onValueChange={(next) => updateField("short_description", next)}
                                    maxLength={200}
                                    className="right-2.5 top-2.5"
                                />
                            )}
                        </div>
                        <p className="text-xs text-muted mt-1 text-end">{formData.short_description.length}/200</p>
                    </div>
                </fieldset>
            </div>
        </EditorChapter>
    );
}
