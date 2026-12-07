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
import { useSidebar } from "@/components/layout/dashboard-layout";
import type { Product } from "@/types/product";
import { ProductEditorHeader } from "./product-editor-header";
import { AutoSaveIndicator } from "./auto-save-indicator";
import { ProductStatsStrip } from "./product-stats-strip";
import { ProductJumpBar, type JumpItem } from "./product-jump-bar";
import { ProductDailyCard } from "./product-daily-card";
import { ProductStorePageCard } from "./product-store-page-card";
import { ProductMoreOptions, MORE_ROW } from "./product-more-options";
import { useMoreRows } from "./more-options";
import { DigitalFieldsSection } from "./digital-fields-section";
import { ServiceFieldsSection } from "./service-fields-section";
import { BundleBuilderSection } from "./bundle-builder-section";
import { VariantOptionsBuilder } from "./variant-options-builder";
import { VariantMatrixTable } from "./variant-matrix-table";
import type { VariantRowData } from "./variant-matrix-table";
import { VariantChangesDialog } from "./variant-changes-dialog";
import { ProductAttributesSection } from "./product-attributes-section";
import { ProductCMSTabs } from "./product-cms-tabs";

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
    variants: { focus: "section-variants" },
    bundle: { focus: "section-bundle" },
    sku: { row: MORE_ROW.codes, focus: "product-sku" },
    slug: { row: MORE_ROW.link, focus: "product-url-handle" },
    tiers: { row: MORE_ROW.tiers, focus: MORE_ROW.tiers },
};

/**
 * One page set like a product sheet, ordered by how often a field is touched
 * (live usage, 6 Dec): the first screen is the product itself (photo, name,
 * price, stock), then chapters for what the shopper reads, sizes, details and
 * note cards, then «خيارات أكثر», a closed list of everything else. A bar
 * under the header jumps between them (Ali picked B, 7 Dec).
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
    // Photo and fields stand side by side only when the fields keep a usable
    // width: from lg with the app menu folded, from xl with it open.
    const { sidebarExpanded } = useSidebar();
    const columnsClass = sidebarExpanded
        ? "xl:grid-cols-[minmax(300px,420px)_minmax(0,1fr)]"
        : "lg:grid-cols-[minmax(300px,420px)_minmax(0,1fr)]";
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
    const moreRows = useMoreRows();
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

    const isPhysicalProduct = formData.product_type === "physical" && !formData.is_supply;

    // One stop per chapter, in page order; the first product in the setup guide has one screen only.
    const jumpItems: JumpItem[] = guideFocus
        ? []
        : [
              { id: "section-daily", label: t("products.ed.nav.basics") },
              { id: "section-store-page", label: formData.is_supply ? t("products.ed.description") : t("products.ed.nav.storePage") },
              ...(isPhysicalProduct
                  ? [{ id: "section-variants", label: t("products.ed.nav.sizes"), note: formData.variant_options.length === 0 ? t("products.ed.nav.empty") : undefined }]
                  : []),
              ...(productId && !formData.is_supply ? [{ id: "section-attributes", label: t("products.ed.nav.details") }] : []),
              { id: "section-notes", label: t("products.ed.noteCards"), note: formData.feature_cards.length > 0 ? String(formData.feature_cards.length) : undefined },
              { id: "section-more", label: t("products.ed.more.title") },
          ];
    const lifetime = mode === "edit" && !formData.is_supply && (
        <ProductStatsStrip timesSold={product?.times_sold} totalRevenue={product?.total_revenue} averageOrderValue={product?.average_order_value} />
    );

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
                saving={editor.saving}
                status={formData.status}
                onSave={() => { editor.save(); }}
                onDiscard={editor.discard}
                onDuplicate={mode === "edit" ? editor.duplicateProduct : undefined}
                onArchive={archived ? undefined : () => updateField("status", "archived")}
                onRestore={archived ? () => updateField("status", "active") : undefined}
                visible={formData.is_supply || archived ? undefined : { on: shownInStore, onChange: setShownInStore }}
                storeUrl={storeUrl}
                readOnly={readOnly}
                nav={jumpItems.length > 0 ? <ProductJumpBar items={jumpItems} aside={lifetime || undefined} /> : undefined}
            >
                {mode === "edit" && (
                    <AutoSaveIndicator isDirty={editor.isDirty} saving={editor.saving} onSave={() => { editor.save(); }} />
                )}
            </ProductEditorHeader>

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

            <div className="max-w-[1320px] mx-auto px-3 sm:px-8 pt-8 pb-24 space-y-10">
                <ProductDailyCard
                    formData={formData}
                    updateField={updateField}
                    productId={productId}
                    reservedQuantity={product?.reserved_quantity}
                    profitMargin={editor.profitMargin}
                    profitAmount={editor.profitAmount}
                    discountPercentage={editor.discountPercentage}
                    showCost={editor.showCost}
                    guideFocus={guideFocus}
                    columnsClass={columnsClass}
                    readOnly={readOnly}
                />

                {!guideFocus && (
                    <>
                        {/* Type-specific fields: a digital product, a service or a bundle. */}
                        {formData.product_type !== "physical" && (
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

                        <ProductStorePageCard formData={formData} updateField={updateField} readOnly={readOnly} />

                        {isPhysicalProduct && (
                            <fieldset id="section-variants" disabled={readOnly} className="min-w-0 space-y-4 scroll-mt-36">
                                <VariantOptionsBuilder options={formData.variant_options} onChange={editor.updateVariantOptions} />
                                {formData.variants.length > 0 && (
                                    <VariantMatrixTable
                                        variants={formData.variants as VariantRowData[]}
                                        options={formData.variant_options.filter((o) => o.name.trim() && o.values.length > 0)}
                                        onUpdateVariant={editor.updateVariantRow}
                                        onBulkUpdateVariants={editor.bulkUpdateVariants}
                                        onApplyToAll={editor.applyToAllVariants}
                                        onDeleteVariants={editor.deleteVariants}
                                        productSku={formData.sku}
                                        takenSkus={editor.takenVariantSkus}
                                        productPrice={formData.price}
                                        productCost={formData.cost}
                                        showCost={editor.showCost}
                                    />
                                )}
                                {editor.pendingVariantDiff && (
                                    <VariantChangesDialog
                                        diff={editor.pendingVariantDiff}
                                        onConfirm={editor.confirmVariantChanges}
                                        onCancel={editor.cancelVariantChanges}
                                    />
                                )}
                            </fieldset>
                        )}

                        {productId && !formData.is_supply && (
                            <fieldset disabled={readOnly} className="min-w-0">
                                <ProductAttributesSection productId={productId} />
                            </fieldset>
                        )}

                        <fieldset disabled={readOnly} className="min-w-0">
                            <ProductCMSTabs
                                noteCards={formData.feature_cards}
                                onNoteCardsChange={(noteCards) => updateField("feature_cards", noteCards)}
                                productId={product?.id}
                            />
                        </fieldset>

                        <ProductMoreOptions
                            editor={editor}
                            mode={mode}
                            productId={productId}
                            reservedQuantity={product?.reserved_quantity}
                            recipeUses={recipeUses}
                            rows={moreRows}
                            readOnly={readOnly}
                        />
                    </>
                )}
            </div>
        </div>
    );
}
