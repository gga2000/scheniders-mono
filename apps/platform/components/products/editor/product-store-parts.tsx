"use client";

import { useEffect, useRef } from "react";
import { ChevronDown } from "lucide-react";
import type { useProductEditor } from "@/hooks/use-product-editor";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { useAttributeDefsQuery } from "@/hooks/use-product-attributes-query";
import { useProductAttributeValuesQuery } from "@/hooks/use-product-attribute-values";
import { cn, formatCount } from "@/lib/utils";
import { BareChapters } from "./editor-chapter";
import { CardTitle, editorCard } from "./editor-card";
import type { useMoreRows } from "./more-options";
import { RichTextEditor } from "./rich-text-editor";
import { NoteCardsTab } from "./note-cards-tab";
import { ProductAttributesSection, attributeLabel } from "./product-attributes-section";
import { VariantOptionsBuilder } from "./variant-options-builder";
import { VariantMatrixTable, type VariantRowData } from "./variant-matrix-table";
import { VariantChangesDialog } from "./variant-changes-dialog";

/** The parts' row ids: the page opens them on a refused save and decides which start open. */
export const PART = {
    description: "section-store-page",
    cards: "section-notes",
    specs: "section-attributes",
    sizes: "section-variants",
} as const;

/** Text the shopper reads, without the editor's tags. */
export function plainText(html: string): string {
    return html.replace(/<[^>]*>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();
}

interface ProductStorePartsProps {
    editor: ReturnType<typeof useProductEditor>;
    /** The saved product: specs write on their own, so they need it. */
    productId?: string;
    rows: ReturnType<typeof useMoreRows>;
    readOnly: boolean;
}

/**
 * What the shopper reads on the product's store page, under the product card
 * (lower part C, 8 Dec): a filled part folds to one line that shows what it
 * holds, an empty part stays open to be filled.
 */
export function ProductStoreParts({ editor, productId, rows, readOnly }: ProductStorePartsProps) {
    const { t, language } = useLanguage();
    const textDir = useTextDir();
    const { formData: f, updateField } = editor;
    const supply = f.is_supply;
    const physical = f.product_type === "physical" && !supply;

    // Specs arrive after the page: an empty list opens its part once, on arrival.
    const { data: defs } = useAttributeDefsQuery();
    const { data: values } = useProductAttributeValuesQuery(supply ? undefined : productId);
    const specsDecided = useRef(false);
    const { open } = rows;
    useEffect(() => {
        if (specsDecided.current || !defs || !values) return;
        specsDecided.current = true;
        if (defs.length > 0 && values.length === 0) open(PART.specs);
    }, [defs, values, open]);

    const part = (id: string, title: string, preview: React.ReactNode, body: React.ReactNode, filled = true) => (
        <PartRow id={id} title={title} preview={preview} filled={filled} open={rows.openRows.has(id)} onToggle={() => rows.toggle(id)} readOnly={readOnly}>
            {body}
        </PartRow>
    );

    const muted = (text: string) => (
        <span dir={textDir} className="truncate text-[13px] text-muted">{text}</span>
    );

    const descText = plainText(f.description);
    const descOpen = rows.openRows.has(PART.description);
    const letters = <span className="shrink-0 text-[12.5px] tabular-nums text-muted">{t("productEditor.parts.letters", { n: formatCount(descText.length) })}</span>;
    const description = part(
        PART.description,
        t("productEditor.parts.description"),
        descText ? (
            <>
                {!descOpen && <span dir="auto" className="min-w-0 truncate text-[13.5px] text-foreground/80">{descText}</span>}
                {letters}
            </>
        ) : (
            muted(t("productEditor.parts.empty"))
        ),
        <RichTextEditor
            labelledBy={`${PART.description}-title`}
            value={f.description}
            onChange={(html) => updateField("description", html)}
            placeholder={t("products.ed.descriptionPh")}
            editable={!readOnly}
        />,
        !!descText,
    );

    if (supply) {
        return (
            <section className={cn(editorCard, "pb-2")}>
                <CardTitle title={t("products.ed.description")} />
                {description}
            </section>
        );
    }

    const cards = f.feature_cards;
    const photos = cards.filter((c) => c.image_url).slice(0, 4);
    const titles = cards.map((c) => c.title.trim()).filter(Boolean).join(" · ");

    const setEnums = (defs ?? []).flatMap((def) => {
        if (def.kind !== "enum") return [];
        const value = values?.find((v) => v.attribute_def_id === def.id)?.value;
        const option = def.options.find((o) => o.value === value);
        return option ? [attributeLabel(option.label_i18n, language, option.value)] : [];
    });
    const setCount = values?.length ?? 0;

    const options = f.variant_options.filter((o) => o.name.trim() && o.values.length > 0);

    return (
        <section aria-labelledby="store-parts-title" className={cn(editorCard, "pb-2")}>
            <div id="store-parts-title">
                <CardTitle title={t("productEditor.parts.title")} hint={t("productEditor.parts.hint")} />
            </div>

            {description}

            {part(
                PART.cards,
                t("productEditor.parts.cards"),
                cards.length > 0 ? (
                    <>
                        {photos.length > 0 && (
                            <span className="flex shrink-0 ps-2">
                                {photos.map((c, i) => (
                                    <img key={i} src={c.image_url} alt="" className="-ms-2 h-[34px] w-[34px] rounded-full border-2 border-[var(--card-bg)] object-cover" />
                                ))}
                            </span>
                        )}
                        <span dir="auto" className="min-w-0 truncate text-[13.5px] text-foreground/80">{titles || formatCount(cards.length)}</span>
                    </>
                ) : (
                    muted(t("productEditor.parts.empty"))
                ),
                <NoteCardsTab noteCards={cards} onChange={(next) => updateField("feature_cards", next)} productId={productId} />,
                cards.length > 0,
            )}

            {productId ? (
                part(
                    PART.specs,
                    t("productEditor.parts.specs"),
                    defs && defs.length === 0 ? (
                        muted(t("attributes.value.noTaxonomy"))
                    ) : setCount > 0 ? (
                        <>
                            {setEnums.slice(0, 2).map((label) => (
                                <span key={label} dir="auto" className="shrink-0 rounded-full bg-[var(--background)] px-2.5 py-1 text-[12.5px] font-medium text-foreground">
                                    {label}
                                </span>
                            ))}
                            <span dir={textDir} className="shrink-0 text-[13px] text-muted">{t("productEditor.parts.specsCount", { n: formatCount(setCount) })}</span>
                        </>
                    ) : (
                        muted(t("productEditor.parts.empty"))
                    ),
                    <BareChapters>
                        <ProductAttributesSection productId={productId} />
                    </BareChapters>,
                    setCount > 0,
                )
            ) : (
                <div className="flex items-center gap-4 border-t border-[var(--card-border)] py-4">
                    <span dir={textDir} className="w-[150px] shrink-0 text-left text-[14.5px] font-semibold text-foreground">{t("productEditor.parts.specs")}</span>
                    {muted(t("productEditor.parts.specsLater"))}
                </div>
            )}

            {physical &&
                part(
                    PART.sizes,
                    t("productEditor.parts.sizes"),
                    options.length > 0 ? (
                        <>
                            <span dir="auto" className="min-w-0 truncate text-[13.5px] text-foreground/80">
                                {options.map((o) => `${o.name}: ${o.values.join("، ")}`).join(" · ")}
                            </span>
                            <span dir={textDir} className="shrink-0 text-[13px] text-muted">{t("productEditor.parts.sizesCount", { n: formatCount(f.variants.length) })}</span>
                        </>
                    ) : (
                        muted(t("productEditor.parts.noSizes"))
                    ),
                    <div className="space-y-4">
                        <VariantOptionsBuilder options={f.variant_options} onChange={editor.updateVariantOptions} />
                        {f.variants.length > 0 && (
                            <VariantMatrixTable
                                variants={f.variants as VariantRowData[]}
                                options={options}
                                onUpdateVariant={editor.updateVariantRow}
                                onBulkUpdateVariants={editor.bulkUpdateVariants}
                                onApplyToAll={editor.applyToAllVariants}
                                onDeleteVariants={editor.deleteVariants}
                                productSku={f.sku}
                                takenSkus={editor.takenVariantSkus}
                                productPrice={f.price}
                                productCost={f.cost}
                                showCost={editor.showCost}
                            />
                        )}
                    </div>,
                    options.length > 0,
                )}

            {/* Outside the folding row: a size change asks before it drops stock, even with the part closed. */}
            {editor.pendingVariantDiff && (
                <VariantChangesDialog diff={editor.pendingVariantDiff} onConfirm={editor.confirmVariantChanges} onCancel={editor.cancelVariantChanges} />
            )}
        </section>
    );
}

interface PartRowProps {
    id: string;
    title: string;
    /** What the part holds today, on one line. */
    preview: React.ReactNode;
    /** An empty part's button says «أضف», a filled one «عدّل». */
    filled: boolean;
    open: boolean;
    onToggle: () => void;
    readOnly: boolean;
    children: React.ReactNode;
}

function PartRow({ id, title, preview, filled, open, onToggle, readOnly, children }: PartRowProps) {
    const { t } = useLanguage();
    const textDir = useTextDir();
    const panelId = `${id}-panel`;
    return (
        <div id={id} className="scroll-mt-36 border-t border-[var(--card-border)]">
            <button
                type="button"
                onClick={onToggle}
                aria-expanded={open}
                aria-controls={panelId}
                className="group flex w-full items-center gap-4 py-4 text-left"
            >
                <span id={`${id}-title`} dir={textDir} className="w-[150px] shrink-0 text-[14.5px] font-semibold text-foreground">
                    {title}
                </span>
                <span className="flex min-w-0 flex-1 items-center gap-2.5 overflow-hidden">{preview}</span>
                <span dir={textDir} className="inline-flex shrink-0 items-center gap-1.5 text-[13px] font-semibold text-foreground group-hover:underline">
                    {open ? t("productEditor.close") : readOnly ? null : filled ? t("productEditor.edit") : t("productEditor.add")}
                    <ChevronDown className={cn("h-3.5 w-3.5 transition-transform", open && "rotate-180")} />
                </span>
            </button>
            {open && (
                // The row's own toggle stays outside: a disabled fieldset would lock it too.
                <fieldset id={panelId} disabled={readOnly} className="min-w-0 pb-5">
                    {children}
                </fieldset>
            )}
        </div>
    );
}
