"use client";

import dynamic from "next/dynamic";
import type { ProductEditorFormData, useProductEditor } from "@/hooks/use-product-editor";
import { useLanguage } from "@/hooks/use-language";
import { formatCount, formatIQD } from "@/lib/utils";
import { TagInput } from "../tags/tag-input";
import { MoreColumn, MoreGroup, MoreOptions, MoreRow } from "./more-options";
import { ProductCodesFields } from "./product-codes-fields";
import { ProductTypeSelector } from "./product-type-selector";
import { ProductKindFields } from "./product-kind-fields";
import { ProductStorefrontSection } from "./product-storefront-section";
import { ProductListingFields } from "./product-listing-fields";
import { StorefrontStockFields } from "./storefront-stock-fields";
import { TieredPricingSection } from "./tiered-pricing-section";
import { OrderBumpsSection } from "./order-bumps-section";
import { LandedCostSection } from "./landed-cost-section";
import { ReorderAlertsSection } from "./reorder-alerts-section";
import { SupplierSection } from "./supplier-section";
import { RecipeSection } from "./recipe-section";
import { PhysicalFieldsSection } from "./physical-fields-section";
import { MadeToOrderSection } from "./made-to-order-section";
import { BoxFieldsSection } from "./box-fields-section";
import { GiftFieldsSection } from "./gift-fields-section";
import { AgeRangeSection } from "./age-range-section";
import { PriceHistoryChart } from "./price-history-chart";
import { InventoryTimeline } from "./inventory-timeline";
import { ActivityLogSection } from "./activity-log-section";

// Rows render their content only when open, so this code (jsbarcode, qrcode,
// batch and location tooling) loads when its row is opened, not with the editor.
const BarcodeGenerator = dynamic(() => import("../barcode/barcode-generator").then((m) => m.BarcodeGenerator));
const BatchManager = dynamic(() => import("../batch-tracking/batch-manager").then((m) => m.BatchManager));
const ProductLocationPicker = dynamic(() => import("../warehouse/product-location-picker").then((m) => m.ProductLocationPicker));

/** Row ids a refused save can open (see the page's refusal targets). */
export const MORE_ROW = { codes: "more-codes", link: "more-link", tiers: "more-tiers" } as const;

interface ProductMoreOptionsProps {
    editor: ReturnType<typeof useProductEditor>;
    mode: "create" | "edit";
    /** The saved product's id: rows that write on their own (tags, batches, locations, recipe) need it. */
    productId?: string;
    reservedQuantity?: number;
    /** Recipe rows that use this supply (null while loading). */
    recipeUses: number | null;
    rows: { openRows: ReadonlySet<string>; toggle: (id: string) => void };
    readOnly: boolean;
}

/**
 * Everything a merchant rarely changes, in one closed list. Each row says what
 * it holds today, so nothing set here is hidden. Fields used by no shop
 * (live count, 6 Dec) live here, not on the page.
 */
export function ProductMoreOptions({ editor, mode, productId, reservedQuantity, recipeUses, rows, readOnly }: ProductMoreOptionsProps) {
    const { t } = useLanguage();
    const { formData: f, updateField, showCost, canEditSuppliers } = editor;
    const none = t("products.ed.more.none");
    const off = t("products.ed.more.off");
    const on = t("products.ed.more.on");
    const openLabel = t("products.ed.more.open");
    const count = (n: number) => (n > 0 ? formatCount(n) : none);
    const isEdit = mode === "edit";
    const sellable = !f.is_supply;
    const physical = f.product_type === "physical";
    const stocked = f.product_type !== "digital" && f.product_type !== "service";

    const row = (id: string, label: string, value: React.ReactNode, children: React.ReactNode) => (
        <MoreRow id={id} label={label} value={value} open={rows.openRows.has(id)} onToggle={() => rows.toggle(id)} readOnly={readOnly}>
            {children}
        </MoreRow>
    );

    return (
        <MoreOptions>
            <MoreColumn>
                <MoreGroup title={t("products.ed.more.group.product")}>
                    {row(
                        MORE_ROW.codes,
                        t("products.ed.more.codes"),
                        [f.short_name.trim(), f.sku.trim()].filter(Boolean).join(" · ") || none,
                        <ProductCodesFields formData={f} updateField={updateField} />,
                    )}
                    {row(
                        "more-barcode",
                        t("products.ed.sec.barcode"),
                        f.barcode ? <span dir="ltr">{f.barcode}</span> : none,
                        <BarcodeGenerator
                            barcode={f.barcode ?? ""}
                            onChange={(barcode) => updateField("barcode", barcode)}
                            productSku={f.sku}
                            productSlug={f.slug}
                        />,
                    )}
                    {row(
                        "more-type",
                        t("products.ed.type"),
                        t(`products.ed.type.${f.product_type}`),
                        <ProductTypeSelector value={f.product_type} onChange={(type) => updateField("product_type", type)} mode={mode} bare />,
                    )}
                    {row(
                        "more-kind",
                        t("products.ed.more.kind"),
                        f.is_supply ? t("products.ed.supply") : f.is_filler ? t("products.ed.filler") : t("products.ed.more.normal"),
                        <ProductKindFields formData={f} updateField={updateField} canReclassifySupply={editor.canReclassifySupply} recipeUses={recipeUses} />,
                    )}
                    {isEdit && productId && row("more-tags", t("products.ed.tags"), openLabel, <TagInput productId={productId} />)}
                    {showCost && row(
                        "more-landed",
                        t("products.ed.more.landed"),
                        f.cost_breakdown_json ? formatIQD(f.cost) : none,
                        <LandedCostSection
                            costBreakdown={f.cost_breakdown_json}
                            onCostBreakdownChange={(breakdown) => updateField("cost_breakdown_json", breakdown)}
                            onCostChange={(cost) => updateField("cost", cost)}
                            price={f.price}
                        />,
                    )}
                </MoreGroup>

                {sellable && (
                    <MoreGroup title={t("products.ed.more.group.selling")}>
                        {stocked && row(
                            "more-store-stock",
                            t("products.ed.more.storeStock"),
                            f.storefront_sold_out
                                ? t("products.ed.more.soldOut")
                                : f.storefront_stock != null
                                ? t("products.ed.more.showsNumber", { n: formatCount(f.storefront_stock) })
                                : t("products.ed.more.followsStock"),
                            <StorefrontStockFields formData={f} updateField={updateField} reservedQuantity={reservedQuantity} />,
                        )}
                        {row(
                            MORE_ROW.tiers,
                            t("products.ed.sec.volume"),
                            count(f.tiered_prices.length),
                            <TieredPricingSection tiers={f.tiered_prices} onChange={(tiers) => updateField("tiered_prices", tiers)} basePrice={f.price} />,
                        )}
                        {row(
                            "more-bumps",
                            t("products.ed.sec.bumps"),
                            count(f.order_bumps.length),
                            <OrderBumpsSection bumps={f.order_bumps} onChange={(bumps) => updateField("order_bumps", bumps)} currentProductId={productId} />,
                        )}
                    </MoreGroup>
                )}

                {isEdit && (
                    <MoreGroup title={t("products.ed.more.group.history")}>
                        {row(
                            "more-price-history",
                            t("products.ed.sec.priceHistory"),
                            count(f.price_history.length),
                            <PriceHistoryChart entries={f.price_history} currentPrice={f.price} />,
                        )}
                        {stocked && row(
                            "more-inventory-history",
                            t("products.ed.sec.invHistory"),
                            count(f.inventory_history.length),
                            <InventoryTimeline entries={f.inventory_history} />,
                        )}
                        {row(
                            "more-activity",
                            t("products.ed.sec.activity"),
                            count(f.activity_log.length),
                            <ActivityLogSection entries={f.activity_log} />,
                        )}
                    </MoreGroup>
                )}
            </MoreColumn>
            <MoreColumn>
                {sellable && (
                    <MoreGroup title={t("products.ed.more.group.store")}>
                        {row(
                            MORE_ROW.link,
                            t("products.ed.more.link"),
                            <span dir="ltr">{f.slug ? `/products/${f.slug}` : none}</span>,
                            <ProductStorefrontSection formData={f} updateField={updateField} autoGenerateSlug={editor.autoGenerateSlug} bare />,
                        )}
                        {row(
                            "more-listing",
                            t("products.ed.more.listing"),
                            <span className="inline-flex items-center gap-2">
                                <span className="tabular-nums">{formatCount(f.display_order)}</span>
                                {f.tag_color && <span aria-hidden className="w-3 h-3 rounded-full" style={{ backgroundColor: f.tag_color }} />}
                            </span>,
                            <ProductListingFields formData={f} updateField={updateField} />,
                        )}
                    </MoreGroup>
                )}

                {stocked && (
                    <MoreGroup title={t("products.ed.more.group.stockroom")}>
                        {row(
                            "more-reorder",
                            t("products.ed.reorder.point"),
                            f.reorder_point != null && f.reorder_point > 0
                                ? formatCount(f.reorder_point)
                                : t("products.ed.more.sameAsLow", { n: formatCount(f.low_stock_threshold) }),
                            <ReorderAlertsSection formData={f} updateField={updateField} bare />,
                        )}
                        {isEdit && productId && row(
                            "more-batch",
                            t("products.ed.sec.batch"),
                            openLabel,
                            <BatchManager productId={productId} productName={f.name} disabled={readOnly} />,
                        )}
                        {isEdit && productId && row(
                            "more-locations",
                            t("products.ed.sec.locations"),
                            openLabel,
                            <ProductLocationPicker productId={productId} disabled={readOnly} />,
                        )}
                        {/* Suppliers carry unit cost, so they are saved only by members who see cost. */}
                        {canEditSuppliers && row(
                            "more-suppliers",
                            t("products.ed.sec.suppliers"),
                            count(f.suppliers.length),
                            <SupplierSection suppliers={f.suppliers} onChange={(suppliers) => updateField("suppliers", suppliers)} showCost={showCost} />,
                        )}
                        {sellable && row(
                            "more-recipe",
                            t("recipe.title"),
                            openLabel,
                            <RecipeSection productId={productId ?? null} productName={f.name} />,
                        )}
                        {physical && row(
                            "more-shipping",
                            t("products.ed.sec.shipping"),
                            f.weight ? t("products.ed.more.weight", { n: formatCount(f.weight) }) : none,
                            <PhysicalFieldsSection formData={f} updateField={updateField} />,
                        )}
                        {sellable && physical && row(
                            "more-mto",
                            t("products.ed.mto"),
                            f.made_to_order
                                ? f.lead_days_min != null && f.lead_days_max != null
                                    ? t("products.ed.more.leadDays", { min: f.lead_days_min, max: f.lead_days_max })
                                    : on
                                : off,
                            <MadeToOrderSection formData={f} updateField={updateField} bare />,
                        )}
                        {sellable && row(
                            "more-box",
                            t("products.ed.box"),
                            f.box_slots != null ? t("products.ed.more.boxSlots", { n: f.box_slots }) : off,
                            <BoxFieldsSection formData={f} updateField={updateField} bare />,
                        )}
                        {sellable && physical && row(
                            "more-gift",
                            t("products.ed.gift"),
                            f.occasions.length > 0 || f.gift_addon ? on : off,
                            <GiftFieldsSection formData={f} updateField={updateField} bare />,
                        )}
                        {sellable && physical && row(
                            "more-ages",
                            t("products.ed.ages"),
                            ageValue(f, t),
                            <AgeRangeSection formData={f} updateField={updateField} bare />,
                        )}
                    </MoreGroup>
                )}
            </MoreColumn>
        </MoreOptions>
    );
}

function ageValue(f: ProductEditorFormData, t: ReturnType<typeof useLanguage>["t"]): string {
    if (f.age_min_years == null && f.age_max_years == null) return t("products.ed.more.allAges");
    return t("products.ed.more.ageRange", { min: f.age_min_years ?? 0, max: f.age_max_years ?? "+" });
}
