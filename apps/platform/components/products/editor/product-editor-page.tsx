"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import type { EditorInvalidField, EditorRefusal } from "@/hooks/use-product-editor";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { ProductEditorHeader } from "./product-editor-header";
import { ProductMainCard } from "./product-main-card";
import { ProductPriceCard } from "./product-price-card";
import { ProductStockCard } from "./product-stock-card";
import { ProductStoreParts } from "./product-store-parts";
import { ProductMoreOptions } from "./product-more-options";
import { ProductSaveBar } from "./product-save-bar";
import { MORE_ROW, PART } from "./part-ids";
import { useProductEditorPage, type ProductEditorPageProps, type SaveOutcome } from "./use-product-editor-page";
import { DigitalFieldsSection } from "./digital-fields-section";
import { ServiceFieldsSection } from "./service-fields-section";
import { BundleBuilderSection } from "./bundle-builder-section";

/** Where a refused save sends the merchant: the folded row to open, then the field to focus. */
const REFUSAL_TARGETS: Record<EditorInvalidField, { row?: string; focus: string }> = {
    name: { focus: "product-name" },
    price: { focus: "product-price" },
    prices: { focus: "product-price" },
    variants: { row: PART.sizes, focus: PART.sizes },
    bundle: { focus: "section-bundle" },
    sku: { row: MORE_ROW.codes, focus: "product-sku" },
    slug: { row: MORE_ROW.link, focus: "product-url-handle" },
    tiers: { row: MORE_ROW.tiers, focus: MORE_ROW.tiers },
};

/**
 * Two columns (Ali, 8 Dec). Left: the product card (photo, name, category,
 * short line), then the store page parts, folded when filled. Right, staying
 * on screen: price, stock and only the options the product uses. Every value
 * sits in a box, and one bar at the bottom saves every change.
 */
export function ProductEditorPage(props: ProductEditorPageProps) {
    const p = useProductEditorPage(props);
    const { editor, mode, productId, readOnly, formData, updateField, rows: moreRows, photos, specs, changed, anyChanged, refusedWith, asksSize, unsaved, guideFocus, hasStock, priceToCheck, archived, product } = p;
    const { t } = useLanguage();
    const textDir = useTextDir();

    // A refused save opens the folded row that holds the field, then focuses it,
    // so a save never fails on a field the merchant cannot see.
    const { openRows, open: openRow } = moreRows;
    const handledRefusal = useRef<EditorRefusal | null>(null);
    useEffect(() => {
        const refusal = editor.refusal;
        if (!refusal || handledRefusal.current === refusal) return;
        const target = REFUSAL_TARGETS[refusal.field];
        if (target.row && !openRows.has(target.row)) {
            openRow(target.row); // runs again once the row is open
            return;
        }
        handledRefusal.current = refusal;
        const el = document.getElementById(target.focus);
        el?.scrollIntoView({ behavior: "smooth", block: "center" });
        if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) el.focus({ preventScroll: true });
    }, [editor.refusal, openRows, openRow]);

    // A line elsewhere on the page opens a folded row and lands in its field, once the row has drawn it.
    const [reveal, setReveal] = useState<{ row: string; focus: string } | null>(null);
    useEffect(() => {
        if (!reveal || !openRows.has(reveal.row)) return;
        const el = document.getElementById(reveal.focus);
        el?.scrollIntoView({ behavior: "smooth", block: "center" });
        el?.focus({ preventScroll: true });
        setReveal(null);
    }, [reveal, openRows]);
    const revealRow = (row: string, focus: string) => {
        openRow(row);
        setReveal({ row, focus });
    };

    /** What the page does once a save ended: it goes to the price that waits for an answer, or back to the top for the next product. */
    const follow = (outcome: SaveOutcome) => {
        if (outcome === "price") document.getElementById("product-price")?.scrollIntoView({ behavior: "smooth", block: "center" });
        if (outcome !== "next") return;
        window.scrollTo({ top: 0, behavior: "smooth" });
        document.getElementById("product-name")?.focus({ preventScroll: true });
    };

    const FOCUS_OF: Record<string, string> = {
        name: "product-name",
        short: "product-short-description",
        category: "product-category",
        price: "product-price",
        compareAt: "product-price",
        cost: "product-price",
        floor: "product-price",
        stock: "product-stock",
        alert: "product-stock",
        storeShows: "product-stock",
        visible: "product-visible",
        parts: "store-parts-title",
    };
    const PART_OF: Record<string, string> = { description: PART.description, cards: PART.cards, specs: PART.specs, size: PART.size, sizes: PART.sizes };
    const jumpTo = (key: string) => {
        // The size has a part only where the look draws it; elsewhere it is one of «خيارات أكثر».
        const part = key === "size" && !asksSize ? undefined : PART_OF[key];
        if (part) {
            Object.values(PART).forEach((id) => id !== part && moreRows.close(id));
            revealRow(part, `${part}-tile`);
            return;
        }
        const el = document.getElementById(FOCUS_OF[key] ?? (key === "photo" || key === "photos" || key === "clip" ? "section-daily" : "section-more"));
        el?.scrollIntoView({ behavior: "smooth", block: "center" });
        if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || el instanceof HTMLButtonElement) el.focus({ preventScroll: true });
    };

    return (
        <div className="bidi-text min-h-screen bg-[var(--background)] [&_:focus-visible]:outline-[color:var(--foreground)]!">
            <ProductEditorHeader
                productName={formData.name}
                mode={mode}
                isDirty={unsaved}
                status={formData.status}
                onDuplicate={mode === "edit" ? editor.duplicateProduct : undefined}
                onArchive={archived ? undefined : () => updateField("status", "archived")}
                onRestore={archived ? () => updateField("status", "active") : undefined}
                visible={formData.is_supply || archived ? undefined : { on: p.shownInStore, onChange: p.setShownInStore }}
                storeUrl={p.storeUrl}
                reportUrl={productId && !formData.is_supply ? `/products/${productId}/report` : undefined}
                readOnly={readOnly}
            />

            {/* Draft recovery banner */}
            <AnimatePresence>
                {editor.hasDraft && !readOnly && (
                    <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: "auto" }}
                        exit={{ opacity: 0, height: 0 }}
                        className="max-w-[1480px] mx-auto px-3 sm:px-6"
                    >
                        {/* In the page's own look: a card on the sand, the dark button the save bar uses. */}
                        <div className="mt-4 flex items-center justify-between gap-4 rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] py-3 ps-5 pe-3">
                            <p dir={textDir} className="text-left text-sm font-medium text-foreground">{t("products.ed.draftFound")}</p>
                            <div className="flex shrink-0 items-center gap-2">
                                <button
                                    type="button"
                                    onClick={editor.dismissDraft}
                                    className="h-9 rounded-xl px-3 text-sm font-medium text-muted transition-colors hover:bg-[var(--background)] hover:text-foreground"
                                >
                                    {t("products.ed.dismiss")}
                                </button>
                                <button
                                    type="button"
                                    onClick={editor.handleRestoreDraft}
                                    className="h-9 rounded-xl bg-neutral-900 px-4 text-sm font-semibold text-white transition-opacity hover:opacity-90 dark:bg-primary dark:text-primary-foreground"
                                >
                                    {t("products.ed.restoreDraft")}
                                </button>
                            </div>
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>

            {/* The columns follow the room the page has, not the window: the app menu takes its share. */}
            <div className="@container/editor max-w-[1480px] mx-auto px-3 sm:px-6 pt-4 pb-28">
                {/* The right column gives up room first on a 13" laptop (360 px at the least), so the name keeps one line. */}
                {/* One column (a narrow window): the product card, then price and stock, then the store page parts.
                    Two columns: price and stock stand beside both, held on screen while the parts scroll by. */}
                {/* A field reached by Tab or a jump stops above the save bar, never under it. */}
                <div className="grid grid-cols-1 items-start gap-5 [&_button]:scroll-mb-28 [&_input]:scroll-mb-28 [&_textarea]:scroll-mb-28 @min-[1060px]/editor:grid-cols-[minmax(0,1fr)_clamp(360px,32cqi,440px)] @min-[1060px]/editor:grid-rows-[auto_1fr]">
                    <div className="min-w-0 space-y-5 @max-[1060px]/editor:order-1">
                        <ProductMainCard
                            formData={formData}
                            updateField={updateField}
                            productId={productId}
                            guideFocus={guideFocus}
                            readOnly={readOnly}
                            nameError={refusedWith("name")}
                            photoChanges={photos.changes}
                            onProfessional={p.photosOffered ? () => void p.makeProfessional().then(follow) : undefined}
                            changed={changed}
                        />

                        {/* Type-specific fields: a digital product, a service or a bundle. */}
                        {!guideFocus && formData.product_type !== "physical" && (
                            <fieldset disabled={readOnly} className="min-w-0">
                                {formData.product_type === "digital" && <DigitalFieldsSection formData={formData} updateField={updateField} />}
                                {formData.product_type === "service" && <ServiceFieldsSection formData={formData} updateField={updateField} />}
                                {formData.product_type === "bundle" && (
                                    <div id="section-bundle" className="scroll-mt-36">
                                        <BundleBuilderSection formData={formData} updateField={updateField} currentProductId={productId} />
                                    </div>
                                )}
                            </fieldset>
                        )}
                    </div>

                    {/* No inner scroll: a column taller than the screen simply scrolls with the page. In one column it
                        steps aside (contents), so the page reads product, price and stock, store page, more options. */}
                    <div className="flex min-w-0 flex-col gap-5 @max-[1060px]/editor:contents @min-[1060px]/editor:sticky @min-[1060px]/editor:top-[76px] @min-[1060px]/editor:col-start-2 @min-[1060px]/editor:row-span-2 @min-[1060px]/editor:row-start-1">
                        {/* One column with room for two: price and stock side by side, as wide as the right column is. */}
                        <fieldset disabled={readOnly} className="flex min-w-0 flex-col gap-5 @max-[1060px]/editor:order-2 @min-[760px]/editor:grid @min-[760px]/editor:grid-cols-2 @min-[760px]/editor:items-start @min-[1060px]/editor:flex @min-[1060px]/editor:items-stretch">
                            <ProductPriceCard
                                formData={formData}
                                updateField={updateField}
                                profitAmount={editor.profitAmount}
                                discountPercentage={editor.discountPercentage}
                                showCost={editor.showCost}
                                showFloor={editor.canSetFloor}
                                priceError={refusedWith("price")}
                                onWebsitePrice={guideFocus ? undefined : () => revealRow(MORE_ROW.storePrice, "product-website-price")}
                                changed={anyChanged("price", "compare_at_price", "cost", "floor_price")}
                                shortPrice={priceToCheck ? { asked: p.priceAsked, onKeep: p.keepSmallPrice } : null}
                                sellUnit={p.sellUnit}
                            />
                            {hasStock && (
                                <div id="section-stock" className="scroll-mt-36">
                                    <ProductStockCard
                                        formData={formData}
                                        updateField={updateField}
                                        reservedQuantity={product?.reserved_quantity}
                                        isNew={mode === "create"}
                                        changed={anyChanged("stock_quantity", "low_stock_threshold", "storefront_stock", "storefront_sold_out")}
                                    />
                                </div>
                            )}
                        </fieldset>
                        {!guideFocus && (
                            <div className="min-w-0 @max-[1060px]/editor:order-4">
                                <ProductMoreOptions
                                    editor={editor}
                                    mode={mode}
                                    productId={productId}
                                    recipeUses={p.recipeUses}
                                    rows={moreRows}
                                    readOnly={readOnly}
                                    asksSize={asksSize}
                                />
                            </div>
                        )}
                    </div>

                    {!guideFocus && (
                        <div className="min-w-0 @max-[1060px]/editor:order-3 @min-[1060px]/editor:col-start-1 @min-[1060px]/editor:row-start-2">
                            <ProductStoreParts
                                editor={editor}
                                productId={productId}
                                specs={specs.changes}
                                rows={moreRows}
                                readOnly={readOnly}
                                changed={changed}
                                asksSize={asksSize}
                                hasStorePage={p.hasStorePage}
                                unsaved={unsaved}
                            />
                        </div>
                    )}
                </div>

                {!readOnly && (
                    <ProductSaveBar
                        editor={editor}
                        mode={mode}
                        hasStock={hasStock}
                        priceToCheck={priceToCheck}
                        photosChanged={photos.count}
                        specsChanged={specs.count}
                        photosSaving={p.sendingHeld}
                        onSave={() => void p.saveAll().then(follow)}
                        onSaveNext={mode === "create" && !guideFocus ? () => void p.saveAll(true).then(follow) : undefined}
                        withCategory={!guideFocus}
                        onJump={jumpTo}
                        onDiscard={p.discardAll}
                    />
                )}
            </div>
        </div>
    );
}
