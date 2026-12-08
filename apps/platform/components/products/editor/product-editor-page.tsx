"use client";

import { useEffect, useRef } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { useProductEditor, type EditorInvalidField, type EditorRefusal } from "@/hooks/use-product-editor";
import { useSupplyRecipeUses } from "@/hooks/use-supply-recipe-uses";
import { useLanguage } from "@/hooks/use-language";
import { useTenant } from "@/hooks/use-tenant";
import { useStorefrontUrl } from "@/hooks/use-storefront-url";
import { useAuth } from "@/components/auth/auth-provider";
import { useGuideSetup } from "@/components/merchant-guide/guide-setup-store";
import type { Product } from "@/types/product";
import { ProductEditorHeader } from "./product-editor-header";
import { ProductMainCard } from "./product-main-card";
import { ProductPriceCard } from "./product-price-card";
import { ProductStockCard } from "./product-stock-card";
import { ProductStoreParts, PART, plainText } from "./product-store-parts";
import { ProductMoreOptions, MORE_ROW } from "./product-more-options";
import { ProductSaveBar } from "./product-save-bar";
import { useMoreRows } from "./more-options";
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
    const storeUrl =
        product?.slug && !product.is_supply && product.is_visible !== false && product.status === "active" && storefrontUrl
            ? `${storefrontUrl}/products/${encodeURIComponent(product.slug)}`
            : undefined;

    // The setup guide's first product: only the fields a first sale needs
    // show (name, photo, price, stock), and the guide follows what is typed.
    const guideStep = useGuideSetup((s) => s.step);
    const setProductDraft = useGuideSetup((s) => s.setProductDraft);
    const guideFocus = mode === "create" && guideStep === "product" && !formData.is_supply;
    const { name: draftName, image_url: draftImage, price: draftPrice, stock_quantity: draftStock } = formData;
    useEffect(() => {
        setProductDraft(guideFocus ? { name: draftName, imageUrl: draftImage, price: draftPrice, stock: draftStock } : null);
    }, [guideFocus, draftName, draftImage, draftPrice, draftStock, setProductDraft]);
    useEffect(() => () => setProductDraft(null), [setProductDraft]);

    // A refused save opens the folded row that holds the field, then focuses it,
    // so a save never fails on a field the merchant cannot see.
    // One open-state for every folding row. Empty store page parts start open,
    // to be filled; filled ones start as one line (specs decide once they load).
    const moreRows = useMoreRows([
        ...(plainText(formData.description) ? [] : [PART.description]),
        ...(formData.feature_cards.length > 0 ? [] : [PART.cards]),
    ]);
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

    // One switch for «ظاهر بالمتجر» (Ali, 6 Dec): the store shows a product that
    // is active and visible. Drafts are gone; an old one turns active when shown.
    const archived = formData.status === "archived";
    const shownInStore = formData.status === "active" && formData.is_visible;
    const setShownInStore = (on: boolean) => {
        updateField("is_visible", on);
        if (on && formData.status !== "active") updateField("status", "active");
    };

    return (
        <div className="min-h-screen bg-[var(--background)]">
            <ProductEditorHeader
                productName={formData.name}
                mode={mode}
                isDirty={editor.isDirty}
                status={formData.status}
                onDuplicate={mode === "edit" ? editor.duplicateProduct : undefined}
                onArchive={archived ? undefined : () => updateField("status", "archived")}
                onRestore={archived ? () => updateField("status", "active") : undefined}
                visible={formData.is_supply || archived ? undefined : { on: shownInStore, onChange: setShownInStore }}
                storeUrl={storeUrl}
                readOnly={readOnly}
            />

            {/* Draft recovery banner */}
            <AnimatePresence>
                {editor.hasDraft && !readOnly && (
                    <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: "auto" }}
                        exit={{ opacity: 0, height: 0 }}
                        className="max-w-[1320px] mx-auto px-3 sm:px-8"
                    >
                        <div className="mt-4 p-4 bg-[var(--pastel-blue)] rounded-xl flex items-center justify-between">
                            <p className="text-sm text-blue-800 dark:text-blue-300">{t("products.ed.draftFound")}</p>
                            <div className="flex items-center gap-2">
                                <button
                                    onClick={editor.dismissDraft}
                                    className="px-3 py-1.5 text-sm text-blue-700 hover:text-blue-900 transition-colors dark:text-blue-300 dark:hover:text-blue-300"
                                >
                                    {t("products.ed.dismiss")}
                                </button>
                                <button
                                    onClick={editor.handleRestoreDraft}
                                    className="px-4 py-1.5 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700 transition-colors"
                                >
                                    {t("products.ed.restoreDraft")}
                                </button>
                            </div>
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>

            {/* The columns follow the room the page has, not the window: the app menu takes its share. */}
            <div className="@container/editor max-w-[1320px] mx-auto px-3 sm:px-8 pt-6 pb-32">
                <div className="grid grid-cols-1 items-start gap-6 @min-[1060px]/editor:grid-cols-[minmax(0,1fr)_440px]">
                    <div className="min-w-0 space-y-6">
                        <ProductMainCard
                            formData={formData}
                            updateField={updateField}
                            productId={productId}
                            guideFocus={guideFocus}
                            readOnly={readOnly}
                            nameRefused={editor.refusal?.field === "name"}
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

                        {!guideFocus && <ProductStoreParts editor={editor} productId={productId} rows={moreRows} readOnly={readOnly} />}
                    </div>

                    {/* Price and stock stay on screen while long store page parts scroll by. No inner
                        scroll: a column taller than the screen simply scrolls with the page. */}
                    <div className="min-w-0 space-y-6 @min-[1060px]/editor:sticky @min-[1060px]/editor:top-[84px]">
                        <fieldset disabled={readOnly} className="min-w-0 space-y-6">
                            <ProductPriceCard
                                formData={formData}
                                updateField={updateField}
                                profitAmount={editor.profitAmount}
                                discountPercentage={editor.discountPercentage}
                                showCost={editor.showCost}
                                priceRefused={editor.refusal?.field === "price"}
                            />
                            {hasStock && (
                                <div id="section-stock" className="scroll-mt-36">
                                    <ProductStockCard
                                        formData={formData}
                                        updateField={updateField}
                                        reservedQuantity={product?.reserved_quantity}
                                        isNew={mode === "create"}
                                    />
                                </div>
                            )}
                        </fieldset>
                        {!guideFocus && (
                            <ProductMoreOptions
                                editor={editor}
                                mode={mode}
                                productId={productId}
                                recipeUses={recipeUses}
                                rows={moreRows}
                                readOnly={readOnly}
                            />
                        )}
                    </div>
                </div>
            </div>

            {!readOnly && <ProductSaveBar editor={editor} mode={mode} hasStock={hasStock} />}
        </div>
    );
}
