"use client";

import { ThumbImg } from "@scheniders/ui/thumb-img";
import { useEffect, useState } from "react";
import { Plus, Ruler } from "lucide-react";
import { partsForCategory, pieceSizeNamed, plainTextToRich, richTextToPlain, showsForCategory, withBuiltIns, type PagePart, type PartValue } from "@scheniders/shared";
import { formSize, type useProductEditor } from "@/hooks/use-product-editor";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { useAttributeDefsQuery } from "@/hooks/use-product-attributes-query";
import { usePageParts } from "@/hooks/use-page-parts";
import { cn, formatCount } from "@/lib/utils";
import { AddPartPopover } from "../page-parts/add-part-popover";
import { PartIcon, partName } from "../page-parts/part-meta";
import { usePartActions } from "../page-parts/use-part-actions";
import { useScopeCategories } from "../page-parts/use-scope-categories";
import { BareChapters } from "./editor-chapter";
import { CardTitle, ChangedDot, EditCue, editorCard } from "./editor-card";
import type { useMoreRows } from "./more-options";
import { LazyPart } from "@/components/layout/lazy-part";
import { NoteCardsTab } from "./note-cards-tab";
import { ProductAttributesSection, attributeLabel } from "./product-attributes-section";
import { VariantOptionsBuilder } from "./variant-options-builder";
import { VariantMatrixTable, type VariantRowData } from "./variant-matrix-table";
import { VariantChangesDialog } from "./variant-changes-dialog";
import { CustomPartFields, customPartMeta, customPartPreview, isEmptyValue } from "./custom-part-fields";
import { PartMenu } from "./part-menu";
import { SizeFields } from "./size-fields";
import { StorePageLink } from "./store-page-link";
import type { SpecChanges } from "./use-spec-changes";

const loadTextEditor = () => import("./rich-text-editor").then((m) => m.RichTextEditor);

/** The built-in parts' row ids: the page opens them on a refused save and decides which start open. */
export const PART = {
    description: "section-store-page",
    cards: "section-notes",
    specs: "section-attributes",
    size: "section-size",
    sizes: "section-variants",
} as const;

const BUILT_IN_ROW: Record<string, string> = { description: PART.description, cards: PART.cards, specs: PART.specs, choices: PART.sizes };
/** A part's row id: the built-ins keep theirs, the owner's own parts go by their id. */
const rowOf = (p: PagePart) => BUILT_IN_ROW[p.kind] ?? `part-${p.id}`;

/** Text the shopper reads, on one line and without the editor's tags. */
export function plainText(html: string): string {
    return richTextToPlain(html).replace(/\s+/g, " ").trim();
}

interface ProductStorePartsProps {
    editor: ReturnType<typeof useProductEditor>;
    /** The saved product: note card photos upload under it. */
    productId?: string;
    /** Specs held until «احفظ», a new product's too. */
    specs: SpecChanges;
    rows: ReturnType<typeof useMoreRows>;
    readOnly: boolean;
    /** Fields changed and not saved yet: a part that holds one gets a dot. */
    changed?: ReadonlySet<string>;
    /** The shop's look draws its products to scale: the size gets a part of its own, beside the specs. */
    asksSize?: boolean;
    /** Shoppers can open this product's page: its card leads to the store editor, where the page's look is set. */
    hasStorePage?: boolean;
    /** Something on the page waits for «احفظ». */
    unsaved?: boolean;
}

/**
 * What the shopper reads on the product's store page, under the product card
 * (lower part C, 8 Dec): a filled part folds to a tile that shows what it
 * holds, two tiles to a row (Ali 10 Dec: use the space better); an empty part
 * stays open to be filled.
 *
 * Which parts, in what order and under what names comes from the shop's own
 * list (Ali 12 Dec: one list, each part picks its categories): this product
 * gets the parts for its category. Each tile's ⋯ changes the list, and
 * «ضيف جزء» adds to it, from here.
 */
export function ProductStoreParts({ editor, productId, specs, rows, readOnly, changed, asksSize = false, hasStorePage = false, unsaved = false }: ProductStorePartsProps) {
    const { t, language } = useLanguage();
    const textDir = useTextDir();
    const { formData: f, updateField } = editor;
    const supply = f.is_supply;
    const physical = f.product_type === "physical" && !supply;

    const { data: defs } = useAttributeDefsQuery();
    const { parts: shopParts } = usePageParts();
    const { categories, counts } = useScopeCategories();
    const actions = usePartActions(shopParts, categories);
    const category = categories.find((c) => c.id === f.category_id) ?? null;
    const options = f.variant_options.filter((o) => o.name.trim() && o.values.length > 0);

    const list = shopParts ?? withBuiltIns([]);
    const onPage = partsForCategory(list, f.category_id).filter((p) => p.kind !== "choices" || physical);
    // A product already sold in sizes keeps its sizes part: a shopper picks one to order.
    const sizesPart = list.find((p) => p.kind === "choices");
    if (physical && options.length > 0 && sizesPart && !onPage.includes(sizesPart)) onPage.push(sizesPart);
    const notHere = list.filter((p) => !onPage.includes(p) && (p.kind !== "choices" || physical));

    // A part is a tile; open, its fields show right under the tile's row, full width, and the tile
    // is their heading. One part open at a time: two open panels under one row could not say whose is whose.
    const partIds = [...onPage.map(rowOf), PART.size];
    // A chip on a new product opens its part, and the chip itself goes: focus lands on the part's tile.
    const [focusTile, setFocusTile] = useState<string | null>(null);
    useEffect(() => {
        if (!focusTile) return;
        document.getElementById(`${focusTile}-tile`)?.focus();
        setFocusTile(null);
    }, [focusTile]);
    const openPart = (id: string) => {
        partIds.forEach((other) => other !== id && rows.close(other));
        rows.open(id);
        setFocusTile(id);
    };
    const dirty = (...fields: string[]) => fields.some((field) => changed?.has(field));
    const cell = ({ id, title, body, ...held }: Pick<PartTileProps, "id" | "title" | "icon" | "meta" | "preview" | "filled" | "edited" | "menu" | "act"> & { body: React.ReactNode }) => {
        const isOpen = rows.openRows.has(id);
        const toggle = () => {
            if (!isOpen) partIds.forEach((other) => other !== id && rows.close(other));
            rows.toggle(id);
        };
        return {
            id,
            title,
            filled: held.filled,
            tile: (place: React.CSSProperties) => <PartTile key={id} id={id} title={title} {...held} open={isOpen} onToggle={toggle} readOnly={readOnly} style={place} />,
            panel: (place: React.CSSProperties) =>
                isOpen ? (
                    <PartPanel key={`${id}-fields`} id={id} title={title} readOnly={readOnly} style={place}>
                        {body}
                    </PartPanel>
                ) : null,
        };
    };

    const tile = (p: PagePart, meta: string | null, preview: React.ReactNode, body: React.ReactNode, filled: boolean, edited: boolean) => {
        const title = partName(p, t);
        return cell({
            id: rowOf(p),
            title,
            icon: <PartIcon kind={p.kind} className="h-7 w-7" />,
            meta,
            preview,
            body,
            filled,
            edited,
            act: p.kind === "fixed" ? t("pageParts.view") : undefined,
            menu: readOnly ? null : <PartMenu part={p} name={title} category={category} categories={categories} counts={counts} actions={actions} />,
        });
    };

    const muted = (text: string) => (
        <span dir={textDir} className="block text-left text-[13px] text-muted">{text}</span>
    );
    // Data in either script: each line takes its own direction, and lines up with the copy.
    const lines = (text: string, clamp: string) => (
        <span dir="auto" className={cn("block text-left text-[14px] leading-relaxed text-foreground/80", clamp)}>{text}</span>
    );

    const descText = plainText(f.description);
    const description = (p: PagePart) =>
        tile(
            p,
            null,
            descText ? lines(descText, "line-clamp-2") : muted(t("productEditor.parts.empty")),
            <LazyPart
                load={loadTextEditor}
                when
                props={{
                    labelledBy: `${rowOf(p)}-title`,
                    // Typed before the editor existed, or imported: its lines stay lines.
                    value: plainTextToRich(f.description),
                    onChange: (html: string) => updateField("description", html),
                    placeholder: t("products.ed.descriptionPh"),
                    editable: !readOnly,
                }}
                // The editor's own waiting box, so nothing moves when it arrives.
                fallback={<div className="w-full min-h-[250px] bg-[var(--card-bg)] border border-[var(--card-border)] rounded-xl animate-pulse" />}
            />,
            !!descText,
            dirty("description"),
        );

    if (supply) {
        const own = description(list.find((p) => p.kind === "description") ?? withBuiltIns([])[0]);
        return (
            <section className={editorCard}>
                <CardTitle title={t("products.ed.description")} />
                {own.tile({})}
                {own.panel({ marginTop: 12 })}
            </section>
        );
    }

    const cards = f.feature_cards;
    const photos = cards.filter((c) => c.image_url).slice(0, 5);
    const titles = cards.map((c) => c.title.trim()).filter(Boolean).join(" · ");

    // Only the spec fields this product's category gets.
    const fields = (defs ?? []).filter((def) => showsForCategory(def.category_ids, f.category_id));
    const setEnums = fields.flatMap((def) => {
        if (def.kind !== "enum") return [];
        const value = specs.values[def.id];
        const option = def.options.find((o) => o.value === value);
        // Named, so «شتوي» reads as the season: a bare value said nothing on its own.
        return option ? [`${attributeLabel(def.name_i18n, language, def.key)}: ${attributeLabel(option.label_i18n, language, option.value)}`] : [];
    });
    const setCount = fields.filter((def) => specs.values[def.id] !== undefined).length;

    const setPartValue = (id: string, value: PartValue) => {
        const next = { ...f.part_values, [id]: value };
        if (isEmptyValue(value)) delete next[id];
        updateField("part_values", next);
    };

    const parts = onPage.map((p) => {
        switch (p.kind) {
            case "description":
                return description(p);
            case "cards":
                return tile(
                    p,
                    cards.length > 0 ? formatCount(cards.length) : null,
                    cards.length > 0 ? (
                        <span className="flex min-w-0 items-center gap-3">
                            {photos.length > 0 && (
                                <span className="flex shrink-0 ps-2">
                                    {photos.map((c, i) => (
                                        <ThumbImg size={40} key={i} src={c.image_url} alt="" className="-ms-2 h-10 w-10 rounded-full border-2 border-[var(--card-bg)] object-cover" />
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
                );
            case "specs":
                return tile(
                    p,
                    setCount > 0 ? formatCount(setCount) : null,
                    defs && fields.length === 0 ? (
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
                        <ProductAttributesSection changes={specs} categoryId={f.category_id} />
                    </BareChapters>,
                    setCount > 0,
                    dirty("specs"),
                );
            case "choices":
                return tile(
                    p,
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
                );
            default: {
                const value = f.part_values[p.id];
                const preview = customPartPreview(p, value, t);
                const count = customPartMeta(p, value);
                return tile(
                    p,
                    count ? formatCount(count) : null,
                    preview ? lines(preview, "line-clamp-2") : muted(t("productEditor.parts.empty")),
                    <CustomPartFields part={p} value={value} onChange={(v) => setPartValue(p.id, v)} labelledBy={`${rowOf(p)}-title`} />,
                    !!preview,
                    JSON.stringify(value ?? null) !== JSON.stringify(editor.savedPartValues[p.id] ?? null),
                );
            }
        }
    });

    // Not one of the shop's own parts: the look draws the piece from these three numbers, so it sits with the specs.
    if (asksSize && physical) {
        const said = pieceSizeNamed(formSize(f), language);
        const size = cell({
            id: PART.size,
            title: t("productEditor.size"),
            icon: (
                <span aria-hidden className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-teal-50 text-teal-700 dark:bg-teal-400/15 dark:text-teal-300">
                    <Ruler className="h-4 w-4" />
                </span>
            ),
            meta: null,
            preview: said ? lines(said, "line-clamp-2") : muted(t("productEditor.size.empty")),
            body: (
                <div className="space-y-2">
                    <SizeFields formData={f} updateField={updateField} drawn />
                    {options.some((o) => o.option_type === "size") && (
                        <button type="button" onClick={() => openPart(PART.sizes)} className="flex max-w-full items-center gap-1.5 text-[13px] font-medium text-foreground underline underline-offset-4 hover:no-underline">
                            <Ruler aria-hidden className="h-3.5 w-3.5 shrink-0" />
                            <span dir={textDir} className="text-left">{t("productEditor.size.perSize")}</span>
                        </button>
                    )}
                </div>
            ),
            filled: said !== null,
            edited: dirty("dimensions_width", "dimensions_depth", "dimensions_height"),
            menu: null,
        });
        parts.splice(parts.findIndex((p) => p.id === PART.specs) + 1, 0, size);
    }

    const addPart = readOnly ? null : (
        <AddPartPopover
            category={category}
            restorable={notHere.map((part) => ({ part, name: partName(part, t) }))}
            onAdd={async (part) => {
                const id = await actions.add(part);
                // Its scope may leave this product out (another category's part): then it only joins the list.
                if (id && showsForCategory(part.category_ids, f.category_id)) openPart(`part-${id}`);
            }}
            onRestore={(part) => {
                actions.restore(part, f.category_id);
                openPart(rowOf(part));
            }}
        >
            <button
                type="button"
                id="store-parts-add"
                className="flex min-h-[88px] w-full items-center justify-center gap-2 rounded-xl border-[1.5px] border-dashed border-[var(--card-border)] text-[14px] font-semibold text-foreground transition-colors hover:border-[var(--foreground-muted)] hover:bg-[var(--background)]"
            >
                <Plus aria-hidden className="h-4 w-4" />
                <span dir={textDir}>{t("pageParts.add")}</span>
            </button>
        </AddPartPopover>
    );

    // A new product with nothing here yet: one row of «+» chips instead of tiles that all say «ماكو بعد».
    // What the shop adds first is the photo, name, price and stock; these are for later, or now with a click.
    const untouched = !productId && parts.every((p) => !p.filled && !rows.openRows.has(p.id));
    if (untouched) {
        return (
            <section aria-labelledby="store-parts-title" className={editorCard}>
                <div id="store-parts-title">
                    <CardTitle title={t("productEditor.parts.title")} hint={t("productEditor.price.optional")} />
                </div>
                <div className="flex flex-wrap gap-2">
                    {parts.map((p) => (
                        <button
                            key={p.id}
                            type="button"
                            disabled={readOnly}
                            onClick={() => openPart(p.id)}
                            className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[var(--background)] px-3.5 text-[14px] font-medium text-foreground transition-colors hover:bg-[var(--card-border)]/45"
                        >
                            <Plus aria-hidden className="h-4 w-4" />
                            <span dir={textDir}>{p.title}</span>
                        </button>
                    ))}
                </div>
                {actions.removeDialog}
            </section>
        );
    }

    // The «ضيف جزء» tile sits after the last part, beside it when the row has room.
    const cells = [...parts, ...(addPart ? [{ id: "store-parts-add", tile: (place: React.CSSProperties) => <div key="add" style={place} className="order-(--o1) @min-[620px]:order-none">{addPart}</div>, panel: () => null }] : [])];
    return (
        <section aria-labelledby="store-parts-title" className={cn(editorCard, "@container")}>
            <div id="store-parts-title">
                <CardTitle
                    title={t("productEditor.parts.title")}
                    aside={productId && hasStorePage && !readOnly ? <StorePageLink productId={productId} unsaved={unsaved} /> : undefined}
                />
            </div>
            {/* Tiles sit two to a row and never move. An open part's fields take the full row right under
                its tile's row: written row by row (two tiles, then the open fields), so Tab reads them in the
                order they show. In one column, CSS order puts the fields right under their own tile. */}
            <div className="grid grid-cols-1 gap-3 @min-[620px]:grid-cols-2">
                {Array.from({ length: Math.ceil(cells.length / 2) }, (_, r) => cells.slice(r * 2, r * 2 + 2)).flatMap((pair, r) => {
                    const place = (j: number, panel = false) => ({ "--o1": (r * 2 + j) * 10 + (panel ? 5 : 0) }) as React.CSSProperties;
                    return [
                        ...pair.map((p, j) => p.tile(place(j))),
                        ...pair.map((p, j) => p.panel(place(j, true))),
                    ];
                })}
            </div>

            {/* Outside the folding part: a size change asks before it drops stock, even with the part closed. */}
            {editor.pendingVariantDiff && (
                <VariantChangesDialog diff={editor.pendingVariantDiff} onConfirm={editor.confirmVariantChanges} onCancel={editor.cancelVariantChanges} />
            )}
            {actions.removeDialog}
        </section>
    );
}

interface PartTileProps {
    id: string;
    title: string;
    icon: React.ReactNode;
    /** A quiet count beside the title: letters, cards, specs set, sizes. */
    meta: string | null;
    /** What the part holds today, in two lines at most. */
    preview: React.ReactNode;
    /** An empty part's button says «ضيف», a filled one «عدّل». */
    filled: boolean;
    /** Changed and not saved yet. */
    edited: boolean;
    open: boolean;
    onToggle: () => void;
    readOnly: boolean;
    /** Its place in one column (CSS order); two columns follow the page order. */
    style: React.CSSProperties;
    /** The part's ⋯: the shop's list, from here. Beside the tile's button, not in it. */
    menu: React.ReactNode;
    /** What its button says instead of «ضيف» or «عدّل». */
    act?: string;
}

/** A part's tile: what it holds, and the button that opens its fields under it. Open, it is their heading. */
function PartTile({ id, title, icon, meta, preview, filled, edited, open, onToggle, readOnly, style, menu, act }: PartTileProps) {
    const { t } = useLanguage();
    const textDir = useTextDir();
    return (
        <div style={style} className="group/tile relative order-(--o1) min-w-0 @min-[620px]:order-none">
            <button
                type="button"
                onClick={onToggle}
                aria-expanded={open}
                aria-controls={open ? id : undefined}
                // Named by its title and action alone; what it holds is read after, not as its name.
                aria-labelledby={`${id}-name ${id}-act`}
                aria-describedby={`${id}-preview`}
                id={`${id}-tile`}
                className={cn(
                    "flex h-full min-w-0 w-full flex-col gap-2.5 rounded-xl p-4 text-left transition-colors",
                    // Open, it turns white with an ink edge, the same edge as its fields below: a black tile
                    // was the heaviest thing on the page and looked like the save bar.
                    open
                        ? "bg-[var(--card-bg)] inset-ring-[1.5px] inset-ring-[var(--foreground)]"
                        : "bg-[var(--background)] hover:bg-[var(--card-border)]/45",
                )}
            >
                <span className={cn("flex w-full items-center justify-between gap-3", menu && "pe-9")}>
                    <span id={`${id}-name`} dir={textDir} className="flex min-w-0 items-center gap-2.5">
                        {icon}
                        {/* A row, not a line of text: the count and the dot follow the title on its own side, each with its gap. */}
                        <span className="flex min-w-0 items-center text-[15px] font-semibold text-foreground">
                            <span id={`${id}-title`} dir="auto" className="min-w-0 truncate">{title}</span>
                            {meta && <span className="ms-2 shrink-0 text-[13px] font-normal tabular-nums text-muted">{meta}</span>}
                            <ChangedDot on={edited} />
                        </span>
                    </span>
                    <EditCue id={`${id}-act`} open={open} label={open ? t("productEditor.close") : readOnly ? "" : (act ?? (filled ? t("productEditor.edit") : t("productEditor.add")))} />
                </span>
                <span id={`${id}-preview`} className="block w-full min-w-0">{preview}</span>
            </button>
            {menu && <span className="absolute end-2.5 top-3">{menu}</span>}
        </div>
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
