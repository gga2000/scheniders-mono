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
 * (lower part C, 8 Dec): a filled part folds to a tile that shows what it
 * holds, two tiles to a row (Ali 10 Dec: use the space better); an empty part
 * stays open to be filled.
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

    const part = (id: string, title: string, meta: string | null, preview: React.ReactNode, body: React.ReactNode, filled = true) => (
        <PartTile key={id} id={id} title={title} meta={meta} preview={preview} filled={filled} open={rows.openRows.has(id)} onToggle={() => rows.toggle(id)} readOnly={readOnly}>
            {body}
        </PartTile>
    );

    const muted = (text: string) => (
        <span dir={textDir} className="block text-left text-[13px] text-muted">{text}</span>
    );
    // Data in either script: each line takes its own direction, and lines up with the copy.
    const lines = (text: string, clamp: string) => (
        <span dir="auto" className={cn("block text-left text-[13.5px] leading-relaxed text-foreground/80", clamp)}>{text}</span>
    );

    const descText = plainText(f.description);
    const description = part(
        PART.description,
        t("productEditor.parts.description"),
        descText ? t("productEditor.parts.letters", { n: formatCount(descText.length) }) : null,
        descText ? lines(descText, "line-clamp-2") : muted(t("productEditor.parts.empty")),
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
            <section className={editorCard}>
                <CardTitle title={t("products.ed.description")} />
                {description}
            </section>
        );
    }

    const cards = f.feature_cards;
    const photos = cards.filter((c) => c.image_url).slice(0, 5);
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
        <section aria-labelledby="store-parts-title" className={cn(editorCard, "@container")}>
            <div id="store-parts-title">
                <CardTitle title={t("productEditor.parts.title")} hint={t("productEditor.parts.hint")} />
            </div>

            {/* Folded parts sit two to a row; an open part takes the whole width, the rest close up behind it. */}
            <div className="grid grid-flow-row-dense grid-cols-1 gap-3 @min-[620px]:grid-cols-2">
                {description}

                {part(
                    PART.cards,
                    t("productEditor.parts.cards"),
                    cards.length > 0 ? formatCount(cards.length) : null,
                    cards.length > 0 ? (
                        <span className="flex min-w-0 items-center gap-3">
                            {photos.length > 0 && (
                                <span className="flex shrink-0 ps-2">
                                    {photos.map((c, i) => (
                                        <img key={i} src={c.image_url} alt="" className="-ms-2 h-10 w-10 rounded-full border-2 border-[var(--card-bg)] object-cover" />
                                    ))}
                                </span>
                            )}
                            {lines(titles || formatCount(cards.length), "line-clamp-2 min-w-0")}
                        </span>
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
                        setCount > 0 ? t("productEditor.parts.specsCount", { n: formatCount(setCount) }) : null,
                        defs && defs.length === 0 ? (
                            muted(t("attributes.value.noTaxonomy"))
                        ) : setEnums.length > 0 ? (
                            <span className="flex flex-wrap gap-1.5">
                                {setEnums.slice(0, 4).map((label) => (
                                    <span key={label} dir="auto" className="rounded-full bg-[var(--card-bg)] px-2.5 py-1 text-[12.5px] font-medium text-foreground">
                                        {label}
                                    </span>
                                ))}
                            </span>
                        ) : (
                            muted(setCount > 0 ? t("productEditor.parts.specsCount", { n: formatCount(setCount) }) : t("productEditor.parts.empty"))
                        ),
                        <BareChapters>
                            <ProductAttributesSection productId={productId} />
                        </BareChapters>,
                        setCount > 0,
                    )
                ) : (
                    <div className="rounded-xl bg-[var(--background)] p-4">
                        <p dir={textDir} className="mb-2.5 text-left text-[14.5px] font-semibold text-foreground">{t("productEditor.parts.specs")}</p>
                        {muted(t("productEditor.parts.specsLater"))}
                    </div>
                )}

                {physical &&
                    part(
                        PART.sizes,
                        t("productEditor.parts.sizes"),
                        options.length > 0 ? t("productEditor.parts.sizesCount", { n: formatCount(f.variants.length) }) : null,
                        options.length > 0
                            ? lines(options.map((o) => `${o.name}: ${o.values.join("، ")}`).join(" · "), "line-clamp-2")
                            : muted(t("productEditor.parts.noSizes")),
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
            </div>

            {/* Outside the folding part: a size change asks before it drops stock, even with the part closed. */}
            {editor.pendingVariantDiff && (
                <VariantChangesDialog diff={editor.pendingVariantDiff} onConfirm={editor.confirmVariantChanges} onCancel={editor.cancelVariantChanges} />
            )}
        </section>
    );
}

interface PartTileProps {
    id: string;
    title: string;
    /** A quiet count beside the title: letters, cards, specs set, sizes. */
    meta: string | null;
    /** What the part holds today, in two lines at most. */
    preview: React.ReactNode;
    /** An empty part's button says «أضف», a filled one «عدّل». */
    filled: boolean;
    open: boolean;
    onToggle: () => void;
    readOnly: boolean;
    children: React.ReactNode;
}

/** Folded, a part is a tile that shows what it holds; open, it spans the card with its fields. */
function PartTile({ id, title, meta, preview, filled, open, onToggle, readOnly, children }: PartTileProps) {
    const { t } = useLanguage();
    const textDir = useTextDir();
    const panelId = `${id}-panel`;
    const head = (
        <span className="flex w-full items-center justify-between gap-3">
            <span dir={textDir} className="min-w-0 truncate text-[14.5px] font-semibold text-foreground">
                <span id={`${id}-title`}>{title}</span>
                {meta && <span className="ms-2 text-[12.5px] font-normal tabular-nums text-muted">{meta}</span>}
            </span>
            <span dir={textDir} className="inline-flex shrink-0 items-center gap-1.5 text-[13px] font-semibold text-foreground group-hover:underline">
                {open ? t("productEditor.close") : readOnly ? null : filled ? t("productEditor.edit") : t("productEditor.add")}
                <ChevronDown className={cn("h-3.5 w-3.5 transition-transform", open && "rotate-180")} />
            </span>
        </span>
    );
    if (!open) {
        return (
            <div id={id} className="min-w-0 scroll-mt-36">
                <button
                    type="button"
                    onClick={onToggle}
                    aria-expanded={false}
                    aria-controls={panelId}
                    className="group flex h-full w-full flex-col gap-2.5 rounded-xl bg-[var(--background)] p-4 text-left transition-colors hover:bg-[var(--card-border)]/45"
                >
                    {head}
                    <span className="block w-full min-w-0">{preview}</span>
                </button>
            </div>
        );
    }
    return (
        <div id={id} className="col-span-full min-w-0 scroll-mt-36 rounded-xl border border-[var(--card-border)] p-4">
            <button type="button" onClick={onToggle} aria-expanded aria-controls={panelId} className="group mb-3 flex w-full text-left">
                {head}
            </button>
            {/* The toggle stays outside: a disabled fieldset would lock it too. */}
            <fieldset id={panelId} disabled={readOnly} className="min-w-0">
                {children}
            </fieldset>
        </div>
    );
}
