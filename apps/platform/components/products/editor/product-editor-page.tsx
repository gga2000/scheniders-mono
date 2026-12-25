"use client";

import { pricePerUnit, productSoldBy } from "@scheniders/shared";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { useProductEditor, type EditorInvalidField, type EditorRefusal } from "@/hooks/use-product-editor";
import { useSupplyRecipeUses } from "@/hooks/use-supply-recipe-uses";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { usePhotosOffered } from "@/hooks/use-photos-offered";
import { useTenant } from "@/hooks/use-tenant";
import { useStorefrontUrl } from "@/hooks/use-storefront-url";
import { useStoreLooks } from "@/hooks/use-store-looks";
import { LOOKS_THAT_DRAW_SIZES } from "@/lib/store-templates/size-looks";
import { useAuth } from "@/components/auth/auth-provider";
import { useGuideSetup } from "@/components/merchant-guide/guide-setup-store";
import { makePhotosPath } from "@/lib/product-photos/links";
import type { Product } from "@/types/product";
import { ProductEditorHeader } from "./product-editor-header";
import { ProductMainCard } from "./product-main-card";
import { ProductPriceCard } from "./product-price-card";
import { ProductStockCard } from "./product-stock-card";
import { ProductStoreParts, PART } from "./product-store-parts";
import { ProductMoreOptions, MORE_ROW } from "./product-more-options";
import { ProductSaveBar } from "./product-save-bar";
import { useMoreRows } from "./more-options";
import { usePhotoChanges } from "./use-photo-changes";
import { useSpecChanges } from "./use-spec-changes";
import { DigitalFieldsSection } from "./digital-fields-section";
import { ServiceFieldsSection } from "./service-fields-section";
import { BundleBuilderSection } from "./bundle-builder-section";

interface ProductEditorPageProps {
    product?: Product | null;
    mode: "create" | "edit";
    /** Create mode: start as an internal supply (Supplies tab → Add). */
    defaultIsSupply?: boolean;
    /** A member without products.edit: everything reads, nothing saves. */
    readOnly?: boolean;
}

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
export function ProductEditorPage({ product, mode, defaultIsSupply = false, readOnly = false }: ProductEditorPageProps) {
    const editor = useProductEditor({ product, mode, defaultIsSupply });
    const { formData, updateField } = editor;
    const { t } = useLanguage();
    const textDir = useTextDir();
    // A supply used in recipes cannot be unticked (the database refuses it).
    const checkRecipeUses = mode === "edit" && !!product?.is_supply;
    const { data: recipeUsesCount, isError: recipeUsesFailed } = useSupplyRecipeUses(product?.id, checkRecipeUses);
    // null while the count loads: the toggle stays locked until it is known. If
    // the count cannot be read, the database still refuses a bad untick.
    const recipeUses = checkRecipeUses ? (recipeUsesCount ?? (recipeUsesFailed ? 0 : null)) : 0;
    const productId = mode === "edit" ? product?.id : undefined;

    // The saved product's store page, for «شوف بالمتجر»: only once it is saved,
    // shown and active, or the link would open a missing page.
    const { tenantId } = useAuth();
    const storefrontUrl = useStorefrontUrl(useTenant().data?.slug ?? "", tenantId);
    const hasStorePage = !!product && !product.is_supply && product.is_visible !== false && product.status === "active";
    const storeUrl = hasStorePage && storefrontUrl ? `${storefrontUrl}/products/${encodeURIComponent(product.slug || product.id)}` : undefined;

    // The setup guide's first product: only the fields a first sale needs
    // show (name, photo, price, stock), and the guide follows what is typed.
    const guideStep = useGuideSetup((s) => s.step);
    const setProductDraft = useGuideSetup((s) => s.setProductDraft);
    const guideFollows = guideStep === "product" && !formData.is_supply;
    const guideFocus = guideFollows && mode === "create";
    const { name: draftName, image_url: draftImage, price: draftPrice, stock_quantity: draftStock } = formData;
    useEffect(() => {
        setProductDraft(guideFollows ? { name: draftName, imageUrl: draftImage, price: draftPrice, stock: draftStock } : null);
    }, [guideFollows, draftName, draftImage, draftPrice, draftStock, setProductDraft]);
    useEffect(() => () => setProductDraft(null), [setProductDraft]);

    // A refused save opens the folded row that holds the field, then focuses it,
    // so a save never fails on a field the merchant cannot see.
    // One open-state for every folding row. Every store page part starts as its
    // tile: a filled one shows what it holds with «عدّل», an empty one says «أضف»
    // (an empty part left open only repeated "nothing yet" beside its own fields).
    const moreRows = useMoreRows([]);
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

    const hasStock = formData.product_type !== "digital" && formData.product_type !== "service";
    const asksSize = useStoreLooks().some((id) => LOOKS_THAT_DRAW_SIZES.has(id));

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

    // Gallery photos and specs wait for the bar with every other change; they go once the product saved.
    const photos = usePhotoChanges(productId);
    const specs = useSpecChanges(productId);
    const [sendingHeld, setSendingHeld] = useState(false);
    // Closing the tab warns while they wait or are going up, like the editor does for its fields.
    const held = photos.count > 0 || specs.count > 0 || sendingHeld;
    const unsaved = editor.isDirty || photos.count > 0 || specs.count > 0;
    useEffect(() => {
        if (!held) return;
        const warn = (e: BeforeUnloadEvent) => {
            e.preventDefault();
            e.returnValue = "";
        };
        window.addEventListener("beforeunload", warn);
        return () => window.removeEventListener("beforeunload", warn);
    }, [held]);
    /** True when every held photo and spec went up. */
    const sendHeld = async (createdId?: string) => {
        setSendingHeld(true);
        const photosSent = await photos.apply(createdId, editor.swapMainPhoto);
        const specsSent = await specs.apply(createdId);
        setSendingHeld(false);
        return photosSent && specsSent;
    };
    // A price under 1,000 is asked about once before it saves («35» meant 35,000); «لا، 35 صحيح» keeps that number.
    const [smallPriceOk, setSmallPriceOk] = useState<number | null>(null);
    // Sold by the kilo: the price people read and type is the kilo's (idea 18).
    const soldByUnit = productSoldBy(formData);
    const unitPrice = soldByUnit ? pricePerUnit(formData.price, soldByUnit.step) : formData.price;
    const [priceAsked, setPriceAsked] = useState(false);
    const priceToCheck =
        !formData.is_supply && formData.price > 0 && unitPrice < 1000 && smallPriceOk !== formData.price && (mode === "create" || editor.changedFields.includes("price"));
    /** `next`: a new product is added and the page clears for the one after it (shops add several in a row). */
    const saveAll = async (next = false): Promise<boolean> => {
        if (priceToCheck) {
            setPriceAsked(true);
            document.getElementById("product-price")?.scrollIntoView({ behavior: "smooth", block: "center" });
            return false;
        }
        setPriceAsked(false);
        // A new product's photos and specs go under the id the save makes, before its edit page opens.
        if (mode === "create") {
            let heldSent = true;
            const saved = await editor.save({ afterCreate: async (id) => (heldSent = await sendHeld(id)), next });
            // A held photo or spec that did not go up opens the new product (the toast says what to add again)
            // instead of being cleared away for the next one.
            if (!saved || !next || !heldSent) return saved;
            photos.clear();
            specs.clear();
            // The part the last product used stays open for the next one (shops fill the same specs for each perfume).
            const parts = Object.values(PART) as string[];
            moreRows.openRows.forEach((id) => !parts.includes(id) && moreRows.close(id));
            window.scrollTo({ top: 0, behavior: "smooth" });
            document.getElementById("product-name")?.focus({ preventScroll: true });
            return true;
        }
        return (await editor.save()) && (await sendHeld());
    };

    // Asked for a new product too: the message that it was added offers them (useProductEditor).
    const photosOffered = usePhotosOffered(!readOnly && !guideFocus && !formData.is_supply);
    const router = useRouter();
    /** They are made of the photo as it is saved, so what waits for the bar is saved first. */
    const makeProfessional = async () => {
        if (!productId) return;
        if ((editor.isDirty || photos.count > 0 || specs.count > 0) && !(await saveAll())) return;
        router.push(makePhotosPath(productId));
    };

    // What changed since the last save gets a dot where it sits, and the bar's names lead to it.
    // A new product is all new: dots there would only repeat the bar's list of what it needs.
    const changed = new Set<string>(mode === "edit" ? [...editor.changedFields, ...(specs.count > 0 ? ["specs"] : [])] : []);
    const anyChanged = (...keys: (keyof typeof formData)[]) => keys.some((k) => changed.has(k));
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
    const discardAll = () => {
        editor.discard();
        photos.clear();
        specs.clear();
    };
    // The name and price say a refused save under their own box.
    const refusedWith = (field: EditorInvalidField) => {
        const r = editor.refusal;
        return r ? ([r, ...(r.also ?? [])].find((x) => x.field === field)?.message ?? null) : null;
    };

    // One switch for «ظاهر بالمتجر» (Ali, 6 Dec): the store shows a product that
    // is active and visible. Drafts are gone; an old one turns active when shown.
    const archived = formData.status === "archived";
    const shownInStore = formData.status === "active" && formData.is_visible;
    const setShownInStore = (on: boolean) => {
        updateField("is_visible", on);
        if (on && formData.status !== "active") updateField("status", "active");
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
                visible={formData.is_supply || archived ? undefined : { on: shownInStore, onChange: setShownInStore }}
                storeUrl={storeUrl}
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
                            onProfessional={photosOffered ? () => void makeProfessional() : undefined}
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
                                shortPrice={priceToCheck ? { asked: priceAsked, onKeep: () => setSmallPriceOk(formData.price) } : null}
                                sellUnit={formData.product_type === "physical" && !formData.is_supply ? {
                                    stickersFor: product?.check_by === "sticker" ? productId : undefined,
                                    lockedReason: formData.variants.length > 0
                                        ? t("sellUnit.lockedSizes")
                                        : (product?.reserved_quantity ?? 0) > 0 ? t("sellUnit.lockedReserved") : null,
                                } : undefined}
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
                                    recipeUses={recipeUses}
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
                                hasStorePage={hasStorePage}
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
                        photosSaving={sendingHeld}
                        onSave={() => void saveAll()}
                        onSaveNext={mode === "create" && !guideFocus ? () => void saveAll(true) : undefined}
                        withCategory={!guideFocus}
                        onJump={jumpTo}
                        onDiscard={discardAll}
                    />
                )}
            </div>
        </div>
    );
}
