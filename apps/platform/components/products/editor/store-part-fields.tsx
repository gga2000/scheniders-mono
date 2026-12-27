"use client";

import { Ruler } from "lucide-react";
import { plainTextToRich } from "@scheniders/shared";
import { LazyPart } from "@/components/layout/lazy-part";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import type { useProductEditor } from "@/hooks/use-product-editor";
import { CustomPartFields } from "./custom-part-fields";
import { BareChapters } from "./editor-chapter";
import { NoteCardsTab } from "./note-cards-tab";
import { ProductAttributesSection } from "./product-attributes-section";
import { SizeFields } from "./size-fields";
import type { SpecChanges } from "./use-spec-changes";
import type { StorePart, useStoreParts } from "./use-store-parts";

const loadTextEditor = () => import("./rich-text-editor").then((m) => m.RichTextEditor);

interface StorePartFieldsProps {
    entry: StorePart;
    editor: ReturnType<typeof useProductEditor>;
    /** The saved product: note card photos upload under it. */
    productId?: string;
    specs: SpecChanges;
    setPartValue: ReturnType<typeof useStoreParts>["setPartValue"];
    readOnly: boolean;
    /** Id of the part's title, which names its fields. */
    titleId: string;
    /** The product is sold in sizes: each can have its own measures, one tap away. */
    onPerSize?: () => void;
}

/** An open part's fields. The sizes and colours are the page's own: a table on a computer, a list on a phone. */
export function StorePartFields({ entry, editor, productId, specs, setPartValue, readOnly, titleId, onPerSize }: StorePartFieldsProps) {
    const { t } = useLanguage();
    const textDir = useTextDir();
    const { formData: f, updateField } = editor;
    const { part } = entry;

    if (!part) {
        return (
            <div className="space-y-2">
                <SizeFields formData={f} updateField={updateField} drawn />
                {onPerSize && (
                    <button type="button" onClick={onPerSize} className="flex max-w-full items-center gap-1.5 text-[13px] font-medium text-foreground underline underline-offset-4 hover:no-underline">
                        <Ruler aria-hidden className="h-3.5 w-3.5 shrink-0" />
                        <span dir={textDir} className="text-left">{t("productEditor.size.perSize")}</span>
                    </button>
                )}
            </div>
        );
    }
    switch (part.kind) {
        case "description":
            return (
                <LazyPart
                    load={loadTextEditor}
                    when
                    props={{
                        labelledBy: titleId,
                        // Typed before the editor existed, or imported: its lines stay lines.
                        value: plainTextToRich(f.description),
                        onChange: (html: string) => updateField("description", html),
                        placeholder: t("products.ed.descriptionPh"),
                        editable: !readOnly,
                    }}
                    // The editor's own waiting box, so nothing moves when it arrives.
                    fallback={<div className="w-full min-h-[250px] bg-[var(--card-bg)] border border-[var(--card-border)] rounded-xl animate-pulse" />}
                />
            );
        case "cards":
            return <NoteCardsTab noteCards={f.feature_cards} onChange={(next) => updateField("feature_cards", next)} productId={productId} />;
        case "specs":
            return (
                <BareChapters>
                    <ProductAttributesSection changes={specs} categoryId={f.category_id} />
                </BareChapters>
            );
        case "choices":
            return null;
        default:
            return <CustomPartFields part={part} value={f.part_values[part.id]} onChange={(v) => setPartValue(part.id, v)} labelledBy={titleId} />;
    }
}
