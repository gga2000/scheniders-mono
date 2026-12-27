"use client";

import { ThumbImg } from "@scheniders/ui/thumb-img";
import { useEffect, useState } from "react";
import { Plus, Ruler } from "lucide-react";
import { showsForCategory } from "@scheniders/shared";
import type { useProductEditor } from "@/hooks/use-product-editor";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { cn } from "@/lib/utils";
import { AddPartPopover } from "../page-parts/add-part-popover";
import { PartIcon } from "../page-parts/part-meta";
import { BareChapters } from "./editor-chapter";
import { CardTitle, ChangedDot, EditCue, editorCard } from "./editor-card";
import type { useMoreRows } from "./more-options";
import { VariantOptionsBuilder } from "./variant-options-builder";
import { VariantMatrixTable, type VariantRowData } from "./variant-matrix-table";
import { VariantChangesDialog } from "./variant-changes-dialog";
import { PART } from "./part-ids";
import { PartMenu } from "./part-menu";
import { StorePageLink } from "./store-page-link";
import { StorePartFields } from "./store-part-fields";
import type { SpecChanges } from "./use-spec-changes";
import { rowOf, useStoreParts, type StorePart } from "./use-store-parts";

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
    const { t } = useLanguage();
    const textDir = useTextDir();
    const { formData: f } = editor;
    const { supply, parts: entries, options, notHere, category, categories, counts, actions, setPartValue } = useStoreParts({ editor, specs, changed, asksSize });

    // A part is a tile; open, its fields show right under the tile's row, full width, and the tile
    // is their heading. One part open at a time: two open panels under one row could not say whose is whose.
    const partIds = [...entries.map((p) => p.id), PART.size];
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
    // Bare: the panel already names the part, the builder's own heading and card would repeat it.
    const sizes = () => (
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
        </BareChapters>
    );
    const perSize = options.some((o) => o.option_type === "size") ? () => openPart(PART.sizes) : undefined;

    const cell = (entry: StorePart) => {
        const { id, title, part, meta, filled, edited, act } = entry;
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
                <PartTile
                    key={id}
                    id={id}
                    title={title}
                    icon={part ? <PartIcon kind={part.kind} className="h-7 w-7" /> : (
                        <span aria-hidden className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-teal-50 text-teal-700 dark:bg-teal-400/15 dark:text-teal-300">
                            <Ruler className="h-4 w-4" />
                        </span>
                    )}
                    meta={meta}
                    preview={<PartPreview entry={entry} />}
                    filled={filled}
                    edited={edited}
                    act={act}
                    menu={part && !readOnly ? <PartMenu part={part} name={title} category={category} categories={categories} counts={counts} actions={actions} /> : null}
                    open={isOpen}
                    onToggle={toggle}
                    readOnly={readOnly}
                    style={place}
                />
            ),
            panel: (place: React.CSSProperties) =>
                isOpen ? (
                    <PartPanel key={`${id}-fields`} id={id} title={title} readOnly={readOnly} style={place}>
                        {part?.kind === "choices" ? sizes() : (
                            <StorePartFields entry={entry} editor={editor} productId={productId} specs={specs} setPartValue={setPartValue} readOnly={readOnly} titleId={`${id}-title`} onPerSize={perSize} />
                        )}
                    </PartPanel>
                ) : null,
        };
    };
    const parts = entries.map(cell);

    if (supply) {
        const [own] = parts;
        return (
            <section className={editorCard}>
                <CardTitle title={t("products.ed.description")} />
                {own.tile({})}
                {own.panel({ marginTop: 12 })}
            </section>
        );
    }

    const addPart = readOnly ? null : (
        <AddPartPopover
            category={category}
            restorable={notHere}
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

/** What a part holds today, in two lines at most. */
function PartPreview({ entry: { says, chips, photos, quiet } }: { entry: StorePart }) {
    const textDir = useTextDir();
    // Data in either script: each line takes its own direction, and lines up with the copy.
    const line = says && <span dir="auto" className={cn("block text-left text-[14px] leading-relaxed text-foreground/80 line-clamp-2", photos && "min-w-0")}>{says}</span>;
    if (line && photos) {
        return (
            <span className="flex min-w-0 items-center gap-3">
                {photos.length > 0 && (
                    <span className="flex shrink-0 ps-2">
                        {photos.map((photo, i) => (
                            <ThumbImg size={40} key={i} src={photo} alt="" className="-ms-2 h-10 w-10 rounded-full border-2 border-[var(--card-bg)] object-cover" />
                        ))}
                    </span>
                )}
                {line}
            </span>
        );
    }
    if (line) return line;
    if (chips && chips.length > 0) {
        return (
            <span className="flex flex-wrap gap-1.5">
                {chips.map((label) => (
                    <span key={label} dir="auto" className="rounded-full bg-[var(--card-bg)] px-2.5 py-1 text-[13px] font-medium text-foreground">
                        {label}
                    </span>
                ))}
            </span>
        );
    }
    return <span dir={textDir} className="block text-left text-[13px] text-muted">{quiet}</span>;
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
