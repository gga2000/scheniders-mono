"use client";

import { useEffect, useState } from "react";
import { ChevronDown, Plus } from "lucide-react";
import type { useProductEditor } from "@/hooks/use-product-editor";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { useAttributeDefsQuery } from "@/hooks/use-product-attributes-query";
import { useProductAttributeValuesQuery } from "@/hooks/use-product-attribute-values";
import { cn, formatCount } from "@/lib/utils";
import { BareChapters } from "./editor-chapter";
import { CardTitle, ChangedDot, editorCard } from "./editor-card";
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
    /** Fields changed and not saved yet: a part that holds one gets a dot. */
    changed?: ReadonlySet<string>;
}

/**
 * What the shopper reads on the product's store page, under the product card
 * (lower part C, 8 Dec): a filled part folds to a tile that shows what it
 * holds, two tiles to a row (Ali 10 Dec: use the space better); an empty part
 * stays open to be filled.
 */
export function ProductStoreParts({ editor, productId, rows, readOnly, changed }: ProductStorePartsProps) {
    const { t, language } = useLanguage();
    const textDir = useTextDir();
    const { formData: f, updateField } = editor;
    const supply = f.is_supply;
    const physical = f.product_type === "physical" && !supply;

    const { data: defs } = useAttributeDefsQuery();
    const { data: values } = useProductAttributeValuesQuery(supply ? undefined : productId);
    // A part is a tile; open, its fields show right under the tile's row, full width, and the tile
    // is their heading. One part open at a time: two open panels under one row could not say whose is whose.
    const partIds = Object.values(PART) as string[];
    // A chip on a new product opens its part, and the chip itself goes: focus lands on the part's tile.
    const [focusTile, setFocusTile] = useState<string | null>(null);
    useEffect(() => {
        if (!focusTile) return;
        document.getElementById(`${focusTile}-tile`)?.focus();
        setFocusTile(null);
    }, [focusTile]);
    const dirty = (...fields: string[]) => fields.some((field) => changed?.has(field));
    const part = (id: string, title: string, meta: string | null, preview: React.ReactNode, body: React.ReactNode, filled = true, edited = false) => {
        const isOpen = rows.openRows.has(id);
        const toggle = () => {
            if (!isOpen) partIds.forEach((other) => other !== id && rows.close(other));
            rows.toggle(id);
        };
        return {
            id,
            title,
            filled,
            tile: (place: React.CSSProperties) => (
                <PartTile key={id} id={id} title={title} meta={meta} preview={preview} filled={filled} edited={edited} open={isOpen} onToggle={toggle} readOnly={readOnly} style={place} />
            ),
            panel: (place: React.CSSProperties) =>
                isOpen ? (
                    <PartPanel key={`${id}-fields`} id={id} title={title} readOnly={readOnly} style={place}>
                        {body}
                    </PartPanel>
                ) : null,
        };
    };

    const muted = (text: string) => (
        <span dir={textDir} className="block text-left text-[13px] text-muted">{text}</span>
    );
    // Data in either script: each line takes its own direction, and lines up with the copy.
    const lines = (text: string, clamp: string) => (
        <span dir="auto" className={cn("block text-left text-[14px] leading-relaxed text-foreground/80", clamp)}>{text}</span>
    );

    const descText = plainText(f.description);
    const description = part(
        PART.description,
        t("productEditor.parts.description"),
        null,
        descText ? lines(descText, "line-clamp-2") : muted(t("productEditor.parts.empty")),
        <RichTextEditor
            labelledBy={`${PART.description}-title`}
            value={f.description}
            onChange={(html) => updateField("description", html)}
            placeholder={t("products.ed.descriptionPh")}
            editable={!readOnly}
        />,
        !!descText,
        dirty("description"),
    );

    if (supply) {
        return (
            <section className={editorCard}>
                <CardTitle title={t("products.ed.description")} />
                {description.tile({})}
                {description.panel({ marginTop: 12 })}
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
        // Named, so «شتوي» reads as the season: a bare value said nothing on its own.
        return option ? [`${attributeLabel(def.name_i18n, language, def.key)}: ${attributeLabel(option.label_i18n, language, option.value)}`] : [];
    });
    const setCount = values?.length ?? 0;

    const options = f.variant_options.filter((o) => o.name.trim() && o.values.length > 0);

    const parts: (ReturnType<typeof part> | ((place: React.CSSProperties) => React.ReactElement))[] = [
        description,
        part(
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
            dirty("feature_cards"),
        ),
        productId ? (
            part(
                PART.specs,
                t("productEditor.parts.specs"),
                setCount > 0 ? formatCount(setCount) : null,
                defs && defs.length === 0 ? (
                    muted(t("attributes.value.noTaxonomy"))
                ) : setEnums.length > 0 ? (
                    <span className="flex flex-wrap gap-1.5">
                        {setEnums.slice(0, 4).map((label) => (
                            <span key={label} dir="auto" className="rounded-full bg-[var(--card-bg)] px-2.5 py-1 text-[13px] font-medium text-foreground">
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
            // A new product: specs write on their own, so they wait for the first save.
            (place: React.CSSProperties) => (
                <div key={PART.specs} style={place} className="order-(--o1) rounded-xl bg-[var(--background)] p-4 @min-[620px]:order-none">
                    <p dir={textDir} className="mb-2.5 text-left text-[15px] font-semibold text-foreground">{t("productEditor.parts.specs")}</p>
                    {muted(t("productEditor.parts.specsLater"))}
                </div>
            )
        ),
    ];
    if (physical) {
        parts.push(
            part(
                PART.sizes,
                t("productEditor.parts.sizes"),
                options.length > 0 ? formatCount(f.variants.length) : null,
                options.length > 0
                    ? lines(options.map((o) => `${o.name}: ${o.values.join("، ")}`).join(" · "), "line-clamp-2")
                    : muted(t("productEditor.parts.noSizes")),
                // Bare: the panel already names the part, the builder's own heading and card would repeat it.
                <BareChapters>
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
                    </div>
                </BareChapters>,
                options.length > 0,
                dirty("variant_options", "variants"),
            ),
        );
    }

    // A new product with nothing here yet: one row of «+» chips instead of tiles that all say «ماكو بعد».
    // What the shop adds first is the photo, name, price and stock; these are for later, or now with a click.
    const tiles = parts.filter((p): p is ReturnType<typeof part> => "tile" in p);
    const untouched = !productId && tiles.every((p) => !p.filled && !rows.openRows.has(p.id));
    if (untouched) {
        return (
            <section aria-labelledby="store-parts-title" className={editorCard}>
                <div id="store-parts-title">
                    <CardTitle title={t("productEditor.parts.title")} hint={t("productEditor.price.optional")} />
                </div>
                <div className="flex flex-wrap gap-2">
                    {tiles.map((p) => (
                        <button
                            key={p.id}
                            type="button"
                            disabled={readOnly}
                            onClick={() => {
                                rows.open(p.id);
                                setFocusTile(p.id);
                            }}
                            className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[var(--background)] px-3.5 text-[14px] font-medium text-foreground transition-colors hover:bg-[var(--card-border)]/45"
                        >
                            <Plus aria-hidden className="h-4 w-4" />
                            <span dir={textDir}>{p.title}</span>
                        </button>
                    ))}
                </div>
                {/* Specs write on their own, under the product's id: said here so a new shop knows where they went. */}
                <p dir={textDir} className="mt-3 text-left text-[13px] text-muted">{t("productEditor.parts.specsAfterSave")}</p>
            </section>
        );
    }

    return (
        <section aria-labelledby="store-parts-title" className={cn(editorCard, "@container")}>
            <div id="store-parts-title">
                <CardTitle title={t("productEditor.parts.title")} />
            </div>
            {/* Tiles sit two to a row and never move. An open part's fields take the full row right under
                its tile's row: written row by row (two tiles, then the open fields), so Tab reads them in the
                order they show. In one column, CSS order puts the fields right under their own tile. */}
            <div className="grid grid-cols-1 gap-3 @min-[620px]:grid-cols-2">
                {Array.from({ length: Math.ceil(parts.length / 2) }, (_, r) => parts.slice(r * 2, r * 2 + 2)).flatMap((pair, r) => {
                    const place = (j: number, panel = false) => ({ "--o1": (r * 2 + j) * 10 + (panel ? 5 : 0) }) as React.CSSProperties;
                    return [
                        ...pair.map((p, j) => ("tile" in p ? p.tile(place(j)) : p(place(j)))),
                        ...pair.map((p, j) => ("tile" in p ? p.panel(place(j, true)) : null)),
                    ];
                })}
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
    /** Changed and not saved yet. */
    edited: boolean;
    open: boolean;
    onToggle: () => void;
    readOnly: boolean;
    /** Its place in one column (CSS order); two columns follow the page order. */
    style: React.CSSProperties;
}

/** A part's tile: what it holds, and the button that opens its fields under it. Open, it is their heading. */
function PartTile({ id, title, meta, preview, filled, edited, open, onToggle, readOnly, style }: PartTileProps) {
    const { t } = useLanguage();
    const textDir = useTextDir();
    return (
        <button
            type="button"
            onClick={onToggle}
            aria-expanded={open}
            aria-controls={open ? id : undefined}
            // Named by its title and action alone; what it holds is read after, not as its name.
            aria-labelledby={`${id}-name ${id}-act`}
            aria-describedby={`${id}-preview`}
            id={`${id}-tile`}
            style={style}
            className={cn(
                "group order-(--o1) flex h-full min-w-0 w-full flex-col gap-2.5 rounded-xl p-4 text-left transition-colors @min-[620px]:order-none",
                // Open, it turns white with an ink edge, the same edge as its fields below: a black tile
                // was the heaviest thing on the page and looked like the save bar.
                open
                    ? "bg-[var(--card-bg)] inset-ring-[1.5px] inset-ring-[var(--foreground)]"
                    : "bg-[var(--background)] hover:bg-[var(--card-border)]/45",
            )}
        >
            <span className="flex w-full items-center justify-between gap-3">
                <span id={`${id}-name`} dir={textDir} className="min-w-0 truncate text-[15px] font-semibold text-foreground">
                    <span id={`${id}-title`}>{title}</span>
                    {meta && <span className="ms-2 text-[13px] font-normal tabular-nums text-muted">{meta}</span>}
                    <ChangedDot on={edited} />
                </span>
                <span id={`${id}-act`} dir={textDir} className="inline-flex shrink-0 items-center gap-1.5 text-[13px] font-semibold text-foreground group-hover:underline">
                    {open ? t("productEditor.close") : readOnly ? null : filled ? t("productEditor.edit") : t("productEditor.add")}
                    <ChevronDown className={cn("h-3.5 w-3.5 transition-transform", open && "rotate-180")} />
                </span>
            </span>
            <span id={`${id}-preview`} className="block w-full min-w-0">{preview}</span>
        </button>
    );
}

/** An open part's fields, right under its tile, which is their heading and their close. */
function PartPanel({ id, title, readOnly, style, children }: { id: string; title: string; readOnly: boolean; style: React.CSSProperties; children: React.ReactNode }) {
    return (
        <section
            id={id}
            aria-label={title}
            style={style}
            className="order-(--o1) col-span-full min-w-0 scroll-mt-36 rounded-xl border-[1.5px] border-[var(--foreground)] p-4 @min-[620px]:order-none"
        >
            {/* Disabled for a viewer; the tile that opens and closes it stays outside, so it still works. */}
            <fieldset disabled={readOnly} className="min-w-0">
                {children}
            </fieldset>
        </section>
    );
}
