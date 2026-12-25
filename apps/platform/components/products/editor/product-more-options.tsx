"use client";

import dynamic from "next/dynamic";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { Plus } from "lucide-react";
import { pieceSizeNamed } from "@scheniders/shared";
import { formSize, type ProductEditorFormData, type useProductEditor } from "@/hooks/use-product-editor";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { cn, formatCount, formatIQD } from "@/lib/utils";
import { TagInput } from "../tags/tag-input";
import { MoreRow, type useMoreRows } from "./more-options";
import { CardTitle, editorCard } from "./editor-card";
import { menuItemClass } from "./product-editor-menu";
import { ProductCodesFields } from "./product-codes-fields";
import { ProductTypeSelector } from "./product-type-selector";
import { ProductKindFields } from "./product-kind-fields";
import { ProductStorefrontSection } from "./product-storefront-section";
import { ProductListingFields } from "./product-listing-fields";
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
import { LabelMarksSection } from "./label-marks-section";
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
const DEFAULT_TAG_COLOR = "#22c55e";

export const MORE_ROW = { codes: "more-codes", link: "more-link", storePrice: "more-store-price", tiers: "more-tiers" } as const;

/** The add menu's groups, in order: 20 rows in one flat list read as a wall. */
const MENU_GROUPS = ["product", "store", "selling", "stockroom", "history"] as const;
const GROUP_OF: Record<string, (typeof MENU_GROUPS)[number]> = {
    [MORE_ROW.link]: "store",
    [MORE_ROW.storePrice]: "store",
    "more-listing": "store",
    [MORE_ROW.tiers]: "selling",
    "more-bumps": "selling",
    "more-landed": "selling",
    "more-gift": "selling",
    "more-suppliers": "stockroom",
    "more-reorder": "stockroom",
    "more-shipping": "stockroom",
    "more-mto": "stockroom",
    "more-batch": "stockroom",
    "more-locations": "stockroom",
    "more-recipe": "stockroom",
    "more-price-history": "history",
    "more-inventory-history": "history",
    "more-activity": "history",
};

interface ProductMoreOptionsProps {
    editor: ReturnType<typeof useProductEditor>;
    mode: "create" | "edit";
    /** The saved product's id: rows that write on their own (tags, batches, locations, recipe) need it. */
    productId?: string;
    /** Recipe rows that use this supply (null while loading). */
    recipeUses: number | null;
    rows: ReturnType<typeof useMoreRows>;
    readOnly: boolean;
    /** The size has its own part on the page (the shop's look draws it): only the weight is asked here. */
    asksSize?: boolean;
}

interface OptionRow {
    id: string;
    label: string;
    value: React.ReactNode;
    /** Holds something today: the row shows without being added. */
    set: boolean;
    body: React.ReactNode;
}

/**
 * The rare options, in the right column under price and stock (two columns,
 * 8 Dec): only the ones the product uses show, each saying what it holds;
 * «ضيف خيار» lists the rest. 56 products use none of most of these (6 Dec).
 */
export function ProductMoreOptions({ editor, mode, productId, recipeUses, rows, readOnly, asksSize = false }: ProductMoreOptionsProps) {
    const { t, language } = useLanguage();
    const textDir = useTextDir();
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
    // Asked beside the specs where the look draws it; a supply has no store page to ask it on.
    const sizeHere = !asksSize || f.is_supply;
    const shipping = [
        f.weight ? t("products.ed.more.weight", { n: formatCount(f.weight) }) : null,
        sizeHere ? pieceSizeNamed(formSize(f), language) : null,
    ].filter(Boolean);

    const list: (OptionRow | false)[] = [
        {
            id: MORE_ROW.codes,
            label: t("products.ed.more.codes"),
            // Two pieces cut on their own: the SKU stays whole, the short name shortens (one joined line lost
            // the SKU's first letters at 1280 px, "HN-FUSION").
            value:
                f.sku.trim() || f.short_name.trim() ? (
                    <span dir="ltr" className="flex min-w-0 justify-end gap-1">
                        {f.sku.trim() && <span className="shrink-0">{f.sku.trim()}</span>}
                        {f.sku.trim() && f.short_name.trim() && <span aria-hidden>·</span>}
                        {f.short_name.trim() && <span dir="auto" className="min-w-0 truncate">{f.short_name.trim()}</span>}
                    </span>
                ) : (
                    none
                ),
            set: !!(f.short_name.trim() || f.sku.trim()),
            body: <ProductCodesFields formData={f} updateField={updateField} />,
        },
        sellable && {
            id: MORE_ROW.link,
            label: t("products.ed.more.link"),
            value: <span dir="ltr">{f.slug ? `/products/${f.slug}` : none}</span>,
            set: !!f.slug,
            body: <ProductStorefrontSection formData={f} updateField={updateField} autoGenerateSlug={editor.autoGenerateSlug} bare only="link" />,
        },
        sellable && {
            id: MORE_ROW.storePrice,
            label: t("products.ed.more.storePrice"),
            value: f.website_price ? formatIQD(f.website_price) : none,
            set: !!f.website_price,
            body: <ProductStorefrontSection formData={f} updateField={updateField} autoGenerateSlug={editor.autoGenerateSlug} bare only="price" />,
        },
        {
            id: "more-barcode",
            label: t("products.ed.sec.barcode"),
            value: f.barcode ? <span dir="ltr">{f.barcode}</span> : none,
            set: !!f.barcode,
            body: <BarcodeGenerator barcode={f.barcode ?? ""} onChange={(barcode) => updateField("barcode", barcode)} productSku={f.sku} productSlug={f.slug} />,
        },
        {
            id: "more-type",
            label: t("products.ed.type"),
            value: t(`products.ed.type.${f.product_type}`),
            set: f.product_type !== "physical",
            body: <ProductTypeSelector value={f.product_type} onChange={(type) => updateField("product_type", type)} mode={mode} bare />,
        },
        {
            id: "more-kind",
            label: t("products.ed.more.kind"),
            value: f.is_supply ? t("products.ed.supply") : f.is_filler ? t("products.ed.filler") : t("products.ed.more.normal"),
            set: f.is_supply || f.is_filler,
            body: <ProductKindFields formData={f} updateField={updateField} canReclassifySupply={editor.canReclassifySupply} recipeUses={recipeUses} />,
        },
        sellable && {
            id: "more-listing",
            label: t("products.ed.more.listing"),
            value: (
                <span className="inline-flex items-center gap-2">
                    <span className="tabular-nums">{formatCount(f.display_order)}</span>
                    {f.tag_color && <span aria-hidden className="w-3 h-3 rounded-full" style={{ backgroundColor: f.tag_color }} />}
                </span>
            ),
            // Green is the colour every product starts with (use-product-editor), so it says nothing.
            set: f.display_order !== 0 || f.tag_color !== DEFAULT_TAG_COLOR,
            body: <ProductListingFields formData={f} updateField={updateField} />,
        },
        sellable && {
            id: MORE_ROW.tiers,
            label: t("products.ed.sec.volume"),
            value: count(f.tiered_prices.length),
            set: f.tiered_prices.length > 0,
            body: <TieredPricingSection tiers={f.tiered_prices} onChange={(tiers) => updateField("tiered_prices", tiers)} basePrice={f.price} />,
        },
        sellable && {
            id: "more-bumps",
            label: t("products.ed.sec.bumps"),
            value: count(f.order_bumps.length),
            set: f.order_bumps.length > 0,
            body: <OrderBumpsSection bumps={f.order_bumps} onChange={(bumps) => updateField("order_bumps", bumps)} currentProductId={productId} />,
        },
        showCost && {
            id: "more-landed",
            label: t("products.ed.more.landed"),
            value: f.cost_breakdown_json ? formatIQD(f.cost) : none,
            set: !!f.cost_breakdown_json,
            body: (
                <LandedCostSection
                    costBreakdown={f.cost_breakdown_json}
                    onCostBreakdownChange={(breakdown) => updateField("cost_breakdown_json", breakdown)}
                    onCostChange={(cost) => updateField("cost", cost)}
                    price={f.price}
                />
            ),
        },
        // Suppliers carry unit cost, so they are saved only by members who see cost.
        stocked && canEditSuppliers && {
            id: "more-suppliers",
            label: t("products.ed.sec.suppliers"),
            value: count(f.suppliers.length),
            set: f.suppliers.length > 0,
            body: <SupplierSection suppliers={f.suppliers} onChange={(suppliers) => updateField("suppliers", suppliers)} showCost={showCost} />,
        },
        stocked && {
            id: "more-reorder",
            label: t("products.ed.reorder.point"),
            value: f.reorder_point != null && f.reorder_point > 0 ? formatCount(f.reorder_point) : t("products.ed.more.sameAsLow", { n: formatCount(f.low_stock_threshold) }),
            set: f.reorder_point != null && f.reorder_point > 0,
            body: <ReorderAlertsSection formData={f} updateField={updateField} bare />,
        },
        stocked && physical && {
            id: "more-shipping",
            label: t(sizeHere ? "products.ed.sec.shipping" : "products.ed.weight"),
            value: shipping.length > 0 ? shipping.join(" · ") : none,
            set: shipping.length > 0,
            body: <PhysicalFieldsSection formData={f} updateField={updateField} withSize={sizeHere} />,
        },
        stocked && sellable && physical && {
            id: "more-mto",
            label: t("products.ed.mto"),
            value: f.made_to_order
                ? f.lead_days_min != null && f.lead_days_max != null
                    ? t("products.ed.more.leadDays", { min: f.lead_days_min, max: f.lead_days_max })
                    : on
                : off,
            set: f.made_to_order,
            body: <MadeToOrderSection formData={f} updateField={updateField} bare />,
        },
        stocked && sellable && {
            id: "more-box",
            label: t("products.ed.box"),
            value: f.box_slots != null ? t("products.ed.more.boxSlots", { n: f.box_slots }) : off,
            set: f.box_slots != null,
            body: <BoxFieldsSection formData={f} updateField={updateField} bare />,
        },
        stocked && sellable && physical && {
            id: "more-gift",
            label: t("products.ed.gift"),
            value: f.occasions.length > 0 || f.gift_addon ? on : off,
            set: f.occasions.length > 0 || !!f.gift_addon,
            body: <GiftFieldsSection formData={f} updateField={updateField} bare />,
        },
        stocked && sellable && physical && {
            id: "more-label",
            label: t("products.ed.label"),
            value: f.label_warnings !== null || f.label_rule !== null ? t("products.ed.label.custom") : t("products.ed.label.sameAsShop"),
            set: f.label_warnings !== null || f.label_rule !== null,
            body: <LabelMarksSection formData={f} updateField={updateField} />,
        },
        stocked && sellable && physical && {
            id: "more-ages",
            label: t("products.ed.ages"),
            value: ageValue(f, t),
            set: f.age_min_years != null || f.age_max_years != null,
            body: <AgeRangeSection formData={f} updateField={updateField} bare />,
        },
        // Rows that write on their own need the saved product; what they hold is read when opened.
        isEdit && !!productId && { id: "more-tags", label: t("products.ed.tags"), value: openLabel, set: false, body: <TagInput productId={productId} /> },
        stocked && isEdit && !!productId && {
            id: "more-batch",
            label: t("products.ed.sec.batch"),
            value: openLabel,
            set: false,
            body: <BatchManager productId={productId} productName={f.name} disabled={readOnly} />,
        },
        stocked && isEdit && !!productId && {
            id: "more-locations",
            label: t("products.ed.sec.locations"),
            value: openLabel,
            set: false,
            body: <ProductLocationPicker productId={productId} disabled={readOnly} />,
        },
        stocked && sellable && { id: "more-recipe", label: t("recipe.title"), value: openLabel, set: false, body: <RecipeSection productId={productId ?? null} productName={f.name} /> },
        isEdit && {
            id: "more-price-history",
            label: t("products.ed.sec.priceHistory"),
            value: count(f.price_history.length),
            set: false,
            body: <PriceHistoryChart entries={f.price_history} currentPrice={f.price} />,
        },
        stocked && isEdit && {
            id: "more-inventory-history",
            label: t("products.ed.sec.invHistory"),
            value: count(f.inventory_history.length),
            set: false,
            body: <InventoryTimeline entries={f.inventory_history} />,
        },
        isEdit && {
            id: "more-activity",
            label: t("products.ed.sec.activity"),
            value: count(f.activity_log.length),
            set: false,
            body: <ActivityLogSection entries={f.activity_log} />,
        },
    ];
    const options = list.filter((r): r is OptionRow => !!r);
    const shown = options.filter((r) => r.set || rows.seen.has(r.id) || rows.openRows.has(r.id));
    const hidden = options.filter((r) => !shown.includes(r));

    return (
        <section id="section-more" className={cn(editorCard, "scroll-mt-36 pb-3")}>
            <CardTitle title={t("productEditor.more.title")} hint={t("productEditor.more.hint")} />
            {/* Nothing on: the title and «ضيف خيار» say it, a "nothing yet" line only repeated it. */}
            {shown.length === 0 ? null : (
                <div className="divide-y divide-[var(--card-border)] border-y border-[var(--card-border)]">
                    {shown.map((r) => (
                        <MoreRow key={r.id} id={r.id} label={r.label} value={r.value} open={rows.openRows.has(r.id)} onToggle={() => rows.toggle(r.id)} readOnly={readOnly}>
                            {r.body}
                        </MoreRow>
                    ))}
                </div>
            )}
            {!readOnly && hidden.length > 0 && (
                <DropdownMenu.Root>
                    <DropdownMenu.Trigger asChild>
                        <button
                            type="button"
                            className="mt-2 inline-flex h-9 items-center gap-1.5 rounded-full px-1 text-[14px] font-medium text-foreground hover:underline"
                        >
                            <Plus className="h-4 w-4" />
                            {t("productEditor.more.add")}
                        </button>
                    </DropdownMenu.Trigger>
                    <DropdownMenu.Portal>
                        <DropdownMenu.Content
                            align="start"
                            sideOffset={6}
                            className="z-50 max-h-[min(60vh,420px)] w-64 overflow-y-auto rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)] p-1 shadow-lg"
                        >
                            {MENU_GROUPS.map((group) => {
                                const items = hidden.filter((r) => (GROUP_OF[r.id] ?? "product") === group);
                                if (items.length === 0) return null;
                                return (
                                    <DropdownMenu.Group key={group} className="py-1 [&+&]:border-t [&+&]:border-[var(--card-border)]">
                                        <DropdownMenu.Label dir={textDir} className="px-3 pb-1 pt-1.5 text-left text-[13px] font-medium text-muted">
                                            {t(`products.ed.more.group.${group}`)}
                                        </DropdownMenu.Label>
                                        {items.map((r) => (
                                            // dir on the words, not the row: an RTL row started its text at the right.
                                            <DropdownMenu.Item key={r.id} className={menuItemClass} onSelect={() => rows.open(r.id)}>
                                                <span dir={textDir}>{r.label}</span>
                                            </DropdownMenu.Item>
                                        ))}
                                    </DropdownMenu.Group>
                                );
                            })}
                        </DropdownMenu.Content>
                    </DropdownMenu.Portal>
                </DropdownMenu.Root>
            )}
        </section>
    );
}

function ageValue(f: ProductEditorFormData, t: ReturnType<typeof useLanguage>["t"]): string {
    if (f.age_min_years == null && f.age_max_years == null) return t("products.ed.more.allAges");
    return t("products.ed.more.ageRange", { min: f.age_min_years ?? 0, max: f.age_max_years ?? "+" });
}
