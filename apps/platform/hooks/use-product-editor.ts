"use client";

import { variantChanges } from "@/lib/variant-changes";
import { bySizeOrder } from "@/lib/products/size-stock";
import { COUNT_NOTE } from "@/lib/products/stock-count";
import { useState, useEffect, useCallback, useRef, useMemo } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { refreshAfterPriceChange, refreshProductRows } from "@/hooks/use-products-query";
import { SERIAL_PRODUCTS_KEY } from "@/hooks/use-order-serials";
import { guideShopKey } from "@/components/merchant-guide/use-merchant-guide-data";
import { toast } from "@/hooks/use-toast";
import type { Product, VariantOptionType, OptionValueMetadata, CostBreakdown } from "@/types/product";
import { cleanOccasions, isCanonicalSlug, parsePartValues, parseProductClip, slugify, productSoldBy, type PartValues, type ProductClip, type SellUnit } from "@scheniders/shared";
import { useProductsCrud } from "@/hooks/use-products-crud";
import { useAutoSave } from "@/hooks/use-auto-save";
import { productRepository } from "@/lib/repositories/product-repository";
import { useAuth } from "@/components/auth/auth-provider";
import { useLanguage } from "@/hooks/use-language";
import { productWriteErrorKey } from "@/lib/product-write-error";
import { productLabelRule, productLabelWarnings } from "@/lib/label-marks";
import { usePermission } from "@/hooks/use-permission";
import { floorPricesKey } from "@/hooks/use-floor-prices";
import { uniqueCopyValue } from "@/lib/unique-copy-value";
import { PERMISSIONS } from "@/lib/permissions";

/**
 * The editor field a refused save points at. The page opens the folded row
 * that holds it, so a save never fails on a field the merchant cannot see.
 */
export type EditorInvalidField = "name" | "price" | "prices" | "variants" | "sku" | "slug" | "tiers" | "bundle";

/** One refused save. A new object each time, so the same field refused twice still reaches the page. */
export interface EditorRefusal {
    field: EditorInvalidField;
    /** What is wrong, in the merchant's words: shown under the field when it has a place for it. */
    message: string;
    /** Other required fields left empty in the same save, marked together so one try shows all that is missing. */
    also?: { field: EditorInvalidField; message: string }[];
}

export interface ProductOptionFormData {
    id?: string;
    name: string;
    values: string[];
    option_type?: VariantOptionType;
    values_metadata?: OptionValueMetadata[];
}

export interface ProductEditorFormData {
    // Basic info
    name: string;
    short_name: string;
    description: string;
    short_description: string;
    sku: string;

    // Media
    image_url: string;
    // The short clip that plays inside the photo (products.clip jsonb)
    clip: ProductClip | null;

    // Pricing
    price: number;
    compare_at_price: number;
    cost: number;
    /** «آخر سعر»: the lowest price staff may give; 0 = not set. Kept in product_floor_prices. */
    floor_price: number;

    // Inventory
    stock_quantity: number;
    low_stock_threshold: number;
    reorder_point: number | null;

    // Status & display
    status: 'draft' | 'active' | 'archived';
    is_supply: boolean;
    is_filler: boolean;
    /** Sold by kg | m | l (null = by the piece); unit_step = the smallest amount. price/cost/stock stay per step. */
    sell_unit: SellUnit | null;
    unit_step: number | null;
    /** Every piece takes its serial number at packing; pieces only. */
    track_serials: boolean;
    tag_color: string;

    // Barcode
    barcode: string;

    // Landed cost
    cost_breakdown_json: CostBreakdown | null;

    // Storefront
    slug: string;
    is_visible: boolean;
    display_order: number;
    category_id: string | null;
    website_price: number | null;
    storefront_stock: number | null;
    storefront_sold_out: boolean;
    /** Build-your-own box: piece count (null = not a box) and the category
     *  whose products are its pieces. */
    box_slots: number | null;
    box_category_id: string | null;
    /** Made after the order (Showroom), with the merchant's making days. */
    made_to_order: boolean;
    lead_days_min: number | null;
    lead_days_max: number | null;
    /** Gift occasions this product fits, and whether it is a gift extra. */
    occasions: string[];
    gift_addon: boolean;
    /** Shipping label marks: null = follow the shop's Settings > Label; [] / "none" = nothing on this product's parcels. */
    label_warnings: string[] | null;
    label_rule: string | null;
    /** Kids: the ages it suits, whole years. */
    age_min_years: number | null;
    age_max_years: number | null;

    // Variant options & variants
    variant_options: ProductOptionFormData[];
    variants: VariantFormData[];

    // Product type
    product_type: 'physical' | 'digital' | 'service' | 'bundle';

    // Physical fields
    weight: number | null;
    dimensions_length: number | null;
    dimensions_width: number | null;
    dimensions_height: number | null;

    // Digital fields
    download_url: string;
    file_size: string;
    license_key_pattern: string;

    // Service fields
    duration_minutes: number | null;
    booking_enabled: boolean;

    // Bundle fields
    bundle_items: BundleItemFormData[];

    // Pricing & commerce
    tiered_prices: TieredPriceFormData[];
    order_bumps: OrderBumpFormData[];

    // Funnel PDP note cards (products.feature_cards jsonb column)
    feature_cards: NoteCardFormData[];

    // The shop's own page parts (products.part_values jsonb), by part id
    part_values: PartValues;

    // Inventory & supply chain
    inventory_history: InventoryHistoryFormData[];
    suppliers: SupplierFormData[];

    // Analytics & activity
    activity_log: ActivityLogFormData[];
    price_history: PriceHistoryFormData[];
}

export interface TieredPriceFormData {
    min_quantity: number;
    max_quantity: number | null;
    price: number;
}

export interface OrderBumpFormData {
    bump_product_id: string;
    discount_percentage: number;
    headline: string;
    description: string;
    display_order: number;
    is_active: boolean;
    bump_product_name?: string;
    bump_product_price?: number;
    bump_product_image?: string;
}

/** Form row for one funnel-PDP note card (products.feature_cards jsonb).
 *  `image_url` is "" while unset — serialized to an absent key on save. */
export interface NoteCardFormData {
    image_url: string;
    title: string;
    body: string;
}

/** Coerce the raw jsonb value into well-shaped form rows; malformed entries
 *  are dropped (mirrors the storefront's coerceFeatureCards in queries.ts). */
function coerceFeatureCards(value: unknown): NoteCardFormData[] {
    if (!Array.isArray(value)) return [];
    return value.flatMap((v) => {
        if (typeof v !== "object" || v === null) return [];
        const o = v as Record<string, unknown>;
        if (typeof o.title !== "string" || typeof o.body !== "string") return [];
        return [{
            title: o.title,
            body: o.body,
            image_url: typeof o.image_url === "string" ? o.image_url : "",
        }];
    });
}

/** Serialize form rows to the persisted [{image_url?, title, body}] shape.
 *  Empty-title cards are stripped; empty image_url is omitted entirely. */
function serializeFeatureCards(cards: NoteCardFormData[]): { image_url?: string; title: string; body: string }[] {
    return cards
        .filter((c) => c.title.trim().length > 0)
        .map((c) => ({
            title: c.title.trim(),
            body: c.body,
            ...(c.image_url.trim() ? { image_url: c.image_url.trim() } : {}),
        }));
}

export interface InventoryHistoryFormData {
    change_type: 'received' | 'sold' | 'returned' | 'adjusted' | 'reserved' | 'quarantined' | 'count' | 'open_box_count';
    quantity_change: number;
    quantity_before: number;
    quantity_after: number;
    reference_id?: string;
    notes?: string;
    changed_by?: string;
    created_at?: string;
}

export interface SupplierFormData {
    supplier_name: string;
    supplier_contact: string;
    supplier_email: string;
    lead_time_days: number | null;
    minimum_order_quantity: number | null;
    unit_cost: number | null;
    notes: string;
    is_primary: boolean;
}

export interface ActivityLogFormData {
    id?: string;
    action: 'created' | 'updated' | 'status_changed' | 'price_changed' | 'image_added' | 'variant_added' | 'variant_removed' | 'inventory_adjusted' | 'published' | 'archived';
    changes_json?: Record<string, { before: unknown; after: unknown }> | null;
    user_id?: string | null;
    created_at: string;
}

export interface PriceHistoryFormData {
    date: string;
    price: number;
    changed_by?: string;
    reason?: string;
}

export interface VariantFormData {
    id?: string;
    name: string;
    price: number;
    cost: number;
    stock_quantity: number;
    sku: string;
    option_values?: Record<string, string>;
    image_url?: string;
    is_enabled?: boolean;
}

export interface BundleItemFormData {
    child_product_id: string;
    quantity: number;
    display_order: number;
    name?: string;
    price?: number;
    image_url?: string;
}

/** The form a new product starts from. */
export const DEFAULT_FORM_DATA: ProductEditorFormData = {
    name: "",
    short_name: "",
    description: "",
    short_description: "",
    sku: "",
    image_url: "",
    price: 0,
    compare_at_price: 0,
    cost: 0,
    floor_price: 0,
    stock_quantity: 0,
    low_stock_threshold: 5,
    reorder_point: null,
    // A new product is meant to sell, so it starts live (Fermi B11); the
    // merchant can still pick Draft before saving.
    status: "active",
    is_supply: false,
    is_filler: false,
    sell_unit: null,
    unit_step: null,
    track_serials: false,
    tag_color: "#22c55e",
    barcode: "",
    cost_breakdown_json: null,
    slug: "",
    is_visible: true,
    display_order: 0,
    category_id: null,
    website_price: null,
    storefront_stock: null,
    storefront_sold_out: false,
    box_slots: null,
    box_category_id: null,
    made_to_order: false,
    lead_days_min: null,
    lead_days_max: null,
    occasions: [],
    gift_addon: false,
    label_warnings: null,
    label_rule: null,
    age_min_years: null,
    age_max_years: null,
    variant_options: [],
    variants: [],
    product_type: "physical",
    weight: null,
    dimensions_length: null,
    dimensions_width: null,
    dimensions_height: null,
    download_url: "",
    file_size: "",
    license_key_pattern: "",
    duration_minutes: null,
    booking_enabled: false,
    bundle_items: [],
    tiered_prices: [],
    order_bumps: [],
    feature_cards: [],
    part_values: {},
    clip: null,
    inventory_history: [],
    suppliers: [],
    activity_log: [],
    price_history: [],
};

/**
 * Generate all variant combinations from option groups.
 * Preserves existing variant data (price, cost, stock, SKU, image) when options change.
 */
function generateVariantCombinations(
    options: ProductOptionFormData[],
    existingVariants: VariantFormData[],
    defaultPrice: number,
    defaultCost: number
): VariantFormData[] {
    if (options.length === 0) return [];

    // Build cartesian product of option values
    const combinations: Record<string, string>[] = options.reduce<Record<string, string>[]>(
        (acc, option) => {
            if (option.values.length === 0) return acc;
            if (acc.length === 0) {
                return option.values.map(v => ({ [option.name]: v }));
            }
            const result: Record<string, string>[] = [];
            for (const existing of acc) {
                for (const value of option.values) {
                    result.push({ ...existing, [option.name]: value });
                }
            }
            return result;
        },
        []
    );

    // Map existing variants by their option_values key for data preservation
    const existingByKey = new Map<string, VariantFormData>();
    for (const v of existingVariants) {
        if (v.option_values) {
            const key = JSON.stringify(v.option_values);
            existingByKey.set(key, v);
        }
    }

    return combinations.map((combo) => {
        const key = JSON.stringify(combo);
        const existing = existingByKey.get(key);
        const name = Object.values(combo).join(" / ");

        if (existing) {
            return { ...existing, name, option_values: combo };
        }

        return {
            name,
            price: defaultPrice,
            cost: defaultCost,
            stock_quantity: 0,
            sku: "",
            option_values: combo,
            is_enabled: true,
        };
    });
}

export interface VariantDiff {
    added: VariantFormData[];
    removed: VariantFormData[];
    unchanged: VariantFormData[];
    hasStockAtRisk: boolean;
    stockAtRiskCount: number;
}

function calculateVariantDiff(
    currentVariants: VariantFormData[],
    newOptions: ProductOptionFormData[],
    defaultPrice: number,
    defaultCost: number
): VariantDiff {
    const validOptions = newOptions.filter(o => o.name.trim() && o.values.length > 0);

    if (validOptions.length === 0) {
        return {
            added: [],
            removed: currentVariants.length > 0 ? [...currentVariants] : [],
            unchanged: [],
            hasStockAtRisk: currentVariants.some(v => v.stock_quantity > 0),
            stockAtRiskCount: currentVariants.filter(v => v.stock_quantity > 0).length,
        };
    }

    // Build new combinations
    const combinations: Record<string, string>[] = validOptions.reduce<Record<string, string>[]>(
        (acc, option) => {
            if (option.values.length === 0) return acc;
            if (acc.length === 0) {
                return option.values.map(v => ({ [option.name]: v }));
            }
            const result: Record<string, string>[] = [];
            for (const existing of acc) {
                for (const value of option.values) {
                    result.push({ ...existing, [option.name]: value });
                }
            }
            return result;
        },
        []
    );

    const newKeys = new Set(combinations.map(c => JSON.stringify(c)));
    const existingByKey = new Map<string, VariantFormData>();
    for (const v of currentVariants) {
        if (v.option_values) {
            existingByKey.set(JSON.stringify(v.option_values), v);
        }
    }

    const added: VariantFormData[] = [];
    const unchanged: VariantFormData[] = [];

    for (const combo of combinations) {
        const key = JSON.stringify(combo);
        const existing = existingByKey.get(key);
        if (existing) {
            unchanged.push(existing);
        } else {
            added.push({
                name: Object.values(combo).join(" / "),
                price: defaultPrice,
                cost: defaultCost,
                stock_quantity: 0,
                sku: "",
                option_values: combo,
                is_enabled: true,
            });
        }
    }

    const removed: VariantFormData[] = [];
    for (const v of currentVariants) {
        if (v.option_values) {
            const key = JSON.stringify(v.option_values);
            if (!newKeys.has(key)) {
                removed.push(v);
            }
        }
    }

    return {
        added,
        removed,
        unchanged,
        hasStockAtRisk: removed.some(v => v.stock_quantity > 0),
        stockAtRiskCount: removed.filter(v => v.stock_quantity > 0).length,
    };
}

/** A saved product as the editor's form holds it. Sizes come in the merchant's order (bySizeOrder), as in the stock count and the order picker. */
export function productToFormData(product: Product): ProductEditorFormData {
    return {
        name: product.name,
        short_name: product.short_name || "",
        description: product.description || "",
        short_description: product.short_description || "",
        sku: product.sku || "",
        image_url: product.image_url || "",
        price: product.price,
        compare_at_price: product.compare_at_price || 0,
        cost: product.cost || 0,
        floor_price: 0, // loaded separately from product_floor_prices
        stock_quantity: product.stock_quantity,
        low_stock_threshold: product.low_stock_threshold,
        reorder_point: product.reorder_point ?? null,
        status: product.status || (product.is_archived ? "archived" : "active"),
        is_supply: product.is_supply,
        is_filler: product.is_filler ?? false,
        sell_unit: productSoldBy(product)?.unit ?? null,
        unit_step: productSoldBy(product)?.step ?? null,
        track_serials: product.track_serials ?? false,
        tag_color: product.tag_color || "#22c55e",
        barcode: product.barcode || "",
        cost_breakdown_json: product.cost_breakdown_json ?? null,
        slug: product.slug || "",
        is_visible: product.is_visible ?? true,
        display_order: product.display_order ?? 0,
        category_id: product.category_id ?? null,
        website_price: product.website_price ?? null,
        storefront_stock: product.storefront_stock ?? null,
        storefront_sold_out: product.storefront_sold_out ?? false,
        box_slots: product.box_slots ?? null,
        box_category_id: product.box_category_id ?? null,
        made_to_order: product.made_to_order ?? false,
        lead_days_min: product.lead_days_min ?? null,
        lead_days_max: product.lead_days_max ?? null,
        occasions: cleanOccasions(product.occasions),
        gift_addon: product.gift_addon ?? false,
        label_warnings: product.label_warnings ?? null,
        label_rule: product.label_rule ?? null,
        age_min_years: product.age_min_years ?? null,
        age_max_years: product.age_max_years ?? null,
        variant_options: [], // loaded separately from product_options table
        variants: [...(product.variants ?? [])].sort(bySizeOrder).map((v) => ({
            id: v.id,
            name: v.name,
            // A variant without its own price sells at the product price.
            price: v.price || product.price || 0,
            cost: v.cost || 0,
            stock_quantity: v.stock_quantity,
            sku: v.sku || "",
            option_values: v.option_values || undefined,
            image_url: v.image_url || undefined,
            is_enabled: v.is_enabled ?? true,
        })),
        product_type: product.product_type || "physical",
        weight: product.weight ?? null,
        dimensions_length: product.dimensions_json?.length ?? null,
        dimensions_width: product.dimensions_json?.width ?? null,
        dimensions_height: product.dimensions_json?.height ?? null,
        download_url: product.download_url || "",
        file_size: product.file_size || "",
        license_key_pattern: product.license_key_pattern || "",
        duration_minutes: product.duration_minutes ?? null,
        booking_enabled: product.booking_enabled || false,
        bundle_items: [],
        tiered_prices: [], // loaded separately from product_tiered_pricing table
        order_bumps: [], // loaded separately from product_order_bumps table
        feature_cards: coerceFeatureCards(product.feature_cards), // jsonb column on products
        part_values: parsePartValues(product.part_values),
        clip: parseProductClip(product.clip),
        inventory_history: [], // loaded separately from inventory_history table
        suppliers: [], // loaded separately from product_suppliers table
        activity_log: [], // loaded separately from product_activity_log table
        price_history: [], // loaded separately from product_price_history table
    };
}

/**
 * website_price is the storefront's override of price. Empty, 0 or the same
 * as price means "sell at price" and is stored as null, so a later price
 * change reaches the store instead of leaving a stale copy behind.
 */
function storeOverride(websitePrice: number | null, price: number): number | null {
    return websitePrice && websitePrice > 0 && websitePrice !== price ? websitePrice : null;
}

/**
 * The box columns as saved: a box needs both a piece count (1–60) and a
 * piece category, so half a setting is stored as no box at all rather
 * than a box the storefront cannot build.
 */
export function boxColumns(f: Pick<ProductEditorFormData, "box_slots" | "box_category_id">): {
    box_slots: number | null;
    box_category_id: string | null;
} {
    const slots = f.box_slots;
    const ok = typeof slots === "number" && Number.isInteger(slots) && slots >= 1 && slots <= 60 && !!f.box_category_id;
    return ok ? { box_slots: slots, box_category_id: f.box_category_id } : { box_slots: null, box_category_id: null };
}

/**
 * The made-to-order columns as saved. The switch is kept as set; the days
 * are kept only as a real range (1–365, from ≤ to; one day alone is both),
 * so the store never shows a making time the merchant did not finish.
 */
export function madeToOrderColumns(f: Pick<ProductEditorFormData, "made_to_order" | "lead_days_min" | "lead_days_max">): {
    made_to_order: boolean;
    lead_days_min: number | null;
    lead_days_max: number | null;
} {
    const day = (n: number | null) => (typeof n === "number" && Number.isInteger(n) && n >= 1 && n <= 365 ? n : null);
    const lo = day(f.lead_days_min);
    const hi = day(f.lead_days_max) ?? lo;
    const ok = f.made_to_order && lo !== null && hi !== null && lo <= hi;
    return { made_to_order: f.made_to_order, lead_days_min: ok ? lo : null, lead_days_max: ok ? hi : null };
}

/** The gift columns as saved: known occasion ids only, once each. */
export function giftColumns(f: Pick<ProductEditorFormData, "occasions" | "gift_addon">): { occasions: string[]; gift_addon: boolean } {
    return { occasions: cleanOccasions(f.occasions), gift_addon: f.gift_addon };
}

/** The label columns as saved: known warning keys once each (at most three) and a known rule, else the shop's. */
export function labelColumns(f: Pick<ProductEditorFormData, "label_warnings" | "label_rule">): { label_warnings: string[] | null; label_rule: string | null } {
    return { label_warnings: productLabelWarnings(f.label_warnings), label_rule: productLabelRule(f.label_rule) };
}

/**
 * The age columns as saved: a real range of whole years (0–18, from ≤ to;
 * one age alone is both), else neither, so the store never shows half a
 * range.
 */
export function ageColumns(f: Pick<ProductEditorFormData, "age_min_years" | "age_max_years">): {
    age_min_years: number | null;
    age_max_years: number | null;
} {
    const year = (n: number | null) => (typeof n === "number" && Number.isInteger(n) && n >= 0 && n <= 18 ? n : null);
    const lo = year(f.age_min_years) ?? year(f.age_max_years);
    const hi = year(f.age_max_years) ?? lo;
    const ok = lo !== null && hi !== null && lo <= hi;
    return { age_min_years: ok ? lo : null, age_max_years: ok ? hi : null };
}

/** Variant writes inside one editor save: the row is re-read once when the save ends. */
const NO_ROW_REFRESH = { refresh: false } as const;

interface UseProductEditorOptions {
    product?: Product | null; // null for new product mode
    mode: "create" | "edit";
    defaultIsSupply?: boolean;
}

export function useProductEditor({ product, mode, defaultIsSupply = false }: UseProductEditorOptions) {
    const router = useRouter();
    const { products: catalogue, addProduct, updateProduct, addVariant, updateVariant, deleteVariant } = useProductsCrud();
    const { tenantId } = useAuth();
    const queryClient = useQueryClient();
    const { t } = useLanguage();
    const { can } = usePermission();
    // Cost is readable only by admins (product_costs, migration
    // 20261031004000), plus a supply's own cost, which is its price. Anyone
    // else loaded no cost, so their saves leave cost untouched instead of
    // writing back the empty value.
    const showCost = can(PERMISSIONS.MANAGE_PRODUCTS) || can(PERMISSIONS.VIEW_FINANCIALS)
        || mode === "create" || !!product?.is_supply;
    // Ticking "supply" changes who may see the cost, so the database lets only
    // cost viewers do it on an existing product (20261103174119).
    const canReclassifySupply = can(PERMISSIONS.MANAGE_PRODUCTS) || can(PERMISSIONS.VIEW_FINANCIALS) || mode === "create";
    // Supplier rows carry unit cost, so save_product_children refuses them from
    // a caller who cannot read cost, even as an empty list. Create mode shows
    // the cost field (the row's own cost is writable) but not this section.
    const canEditSuppliers = can(PERMISSIONS.MANAGE_PRODUCTS) || can(PERMISSIONS.VIEW_FINANCIALS)
        || !!product?.is_supply;
    // «آخر سعر» is set by whoever sets the price; the rest of the shop reads it in the order window.
    const canSetFloor = can(PERMISSIONS.MANAGE_PRODUCTS);

    // Variant SKUs other products use; variant SKUs are unique per store.
    const takenVariantSkus = useMemo(
        () => new Set(catalogue.flatMap((p) => (p.id === product?.id ? [] : (p.variants ?? []).flatMap((v) => (v.sku ? [v.sku] : []))))),
        [catalogue, product?.id],
    );

    const emptyForm = useMemo(
        () => (defaultIsSupply ? { ...DEFAULT_FORM_DATA, is_supply: true } : DEFAULT_FORM_DATA),
        [defaultIsSupply]
    );
    const initialData = useMemo(() =>
        product ? productToFormData(product) : emptyForm,
        [product, emptyForm]
    );

    const [formData, setFormData] = useState<ProductEditorFormData>(initialData);
    const [saving, setSaving] = useState(false);
    const [refusal, setRefusal] = useState<EditorRefusal | null>(null);
    // The product «أضف وواحد ثاني» just added, and how many it added on this page: the save bar says so.
    const [lastAdded, setLastAdded] = useState<{ id: string; name: string; count: number } | null>(null);
    const initialDataRef = useRef(initialData);
    // The product's updated_at when this editor loaded it (then after each of
    // its own saves). A save only applies if the row still carries it.
    const baseUpdatedAtRef = useRef<string | null>(product?.updated_at ?? null);

    // Reset form only when navigating to a different product — NOT on every
    // refetch. TanStack invalidation returns a new `products` array reference
    // on each settled mutation; depending on `product` (object identity) would
    // wipe in-flight user edits and reset `initialDataRef`, making isDirty go
    // false after the first successful save.
    useEffect(() => {
        const newData = product ? productToFormData(product) : emptyForm;
        setFormData(newData);
        initialDataRef.current = newData;
        baseUpdatedAtRef.current = product?.updated_at ?? null;
    }, [product?.id, emptyForm]);

    const [pendingVariantDiff, setPendingVariantDiff] = useState<VariantDiff | null>(null);
    const [pendingOptions, setPendingOptions] = useState<ProductOptionFormData[] | null>(null);
    const [previousOptions, setPreviousOptions] = useState<ProductOptionFormData[] | null>(null);

    // Load related data from separate tables when editing
    const [relatedDataLoaded, setRelatedDataLoaded] = useState(false);
    useEffect(() => {
        if (!product?.id || mode !== "edit") return;
        let cancelled = false;

        async function loadRelatedData() {
            try {
                const [
                    options,
                    tieredPrices,
                    orderBumps,
                    inventoryHistory,
                    suppliers,
                    activityLog,
                    priceHistory,
                    bundleItems,
                    floorPrice,
                ] = await Promise.all([
                    productRepository.getProductOptions(product!.id),
                    productRepository.getTieredPrices(product!.id),
                    productRepository.getOrderBumps(product!.id),
                    productRepository.getInventoryHistory(product!.id),
                    productRepository.getSuppliers(product!.id),
                    productRepository.getActivityLog(product!.id),
                    productRepository.getPriceHistory(product!.id),
                    productRepository.getBundleItems(product!.id),
                    productRepository.getFloorPrice(product!.id),
                ]);

                if (cancelled) return;

                const relatedUpdates: Partial<ProductEditorFormData> = {
                    floor_price: floorPrice ?? 0,
                    variant_options: options.map((o) => ({
                        id: o.id,
                        name: o.name,
                        values: o.values || [],
                        option_type: o.option_type || 'custom',
                        values_metadata: o.values_metadata || null,
                    })),
                    tiered_prices: tieredPrices.map((t) => ({
                        min_quantity: t.min_quantity,
                        max_quantity: t.max_quantity,
                        price: t.price,
                    })),
                    order_bumps: orderBumps.map((b) => ({
                        bump_product_id: b.bump_product_id,
                        discount_percentage: b.discount_percentage,
                        fixed_price: b.fixed_price ?? null,
                        headline: b.headline || "",
                        description: b.description || "",
                        display_order: b.display_order,
                        is_active: b.is_active,
                    })),
                    inventory_history: inventoryHistory.map((h) => ({
                        change_type: h.change_type,
                        quantity_change: h.quantity_change,
                        quantity_before: h.quantity_before,
                        quantity_after: h.quantity_after,
                        reference_id: h.reference_id,
                        notes: h.notes,
                        changed_by: h.changed_by,
                        created_at: h.created_at,
                    })),
                    suppliers: suppliers.map((s) => ({
                        supplier_name: s.supplier_name,
                        supplier_contact: s.supplier_contact || "",
                        supplier_email: s.supplier_email || "",
                        lead_time_days: s.lead_time_days,
                        minimum_order_quantity: s.minimum_order_quantity,
                        unit_cost: s.unit_cost,
                        notes: s.notes || "",
                        is_primary: s.is_primary,
                    })),
                    activity_log: activityLog.map((a) => ({
                        id: a.id,
                        action: a.action,
                        changes_json: a.changes_json,
                        user_id: a.user_id,
                        created_at: a.created_at,
                    })),
                    price_history: priceHistory.map((p) => ({
                        date: p.created_at,
                        price: Number(p.new_price),
                        changed_by: p.changed_by,
                        reason: p.reason,
                    })),
                    bundle_items: bundleItems.map((b) => ({
                        child_product_id: b.child_product_id,
                        quantity: b.quantity,
                        display_order: b.display_order,
                    })),
                };

                // Baseline for dirty detection is server-loaded data + related
                // rows. Don't derive it from `prev` — `prev` may contain the
                // user's in-flight edits, which would incorrectly mark the form
                // clean.
                const serverBaseline = product
                    ? { ...productToFormData(product), ...relatedUpdates }
                    : { ...DEFAULT_FORM_DATA, ...relatedUpdates };
                initialDataRef.current = serverBaseline as ProductEditorFormData;
                setFormData((prev) => ({ ...prev, ...relatedUpdates }));
                setRelatedDataLoaded(true);
            } catch (error) {
                console.error("Error loading related product data:", error);
                if (!cancelled) toast.error(t("products.ed.err.relatedLoad"));
            }
        }

        loadRelatedData();
        return () => { cancelled = true; };
    }, [product?.id, mode, t]);

    // Auto-save
    const autoSaveKey = mode === "create"
        ? "product-editor-new"
        : `product-editor-${product?.id}`;

    // Dirty detection
    const isDirty = useMemo(() => {
        return JSON.stringify(formData) !== JSON.stringify(initialDataRef.current);
    }, [formData]);
    // The fields that differ from the last save, so the save bar can name them.
    const changedFields = useMemo(() => {
        const saved = initialDataRef.current;
        return (Object.keys(formData) as (keyof ProductEditorFormData)[]).filter(
            (k) => JSON.stringify(formData[k]) !== JSON.stringify(saved[k]),
        );
    }, [formData]);

    // Only unsaved edits are kept as a draft, tied to the product version they
    // were made on, so an old draft can never be offered over newer changes.
    const { hasDraft, restoreDraft, clearDraft } = useAutoSave({
        key: autoSaveKey,
        data: formData,
        enabled: isDirty,
        version: product?.updated_at ?? null,
    });

    // Navigation guard
    useEffect(() => {
        if (!isDirty) return;

        const handleBeforeUnload = (e: BeforeUnloadEvent) => {
            e.preventDefault();
            e.returnValue = "";
        };

        window.addEventListener("beforeunload", handleBeforeUnload);
        return () => window.removeEventListener("beforeunload", handleBeforeUnload);
    }, [isDirty]);

    // Update a single field
    const updateField = useCallback(<K extends keyof ProductEditorFormData>(
        field: K,
        value: ProductEditorFormData[K]
    ) => {
        setFormData((prev) => ({ ...prev, [field]: value }));
    }, []);

    // Update multiple fields at once
    const updateFields = useCallback((updates: Partial<ProductEditorFormData>) => {
        setFormData((prev) => ({ ...prev, ...updates }));
    }, []);

    // Slug generation — uses the shared Unicode-aware slugify so Arabic /
    // Kurdish product names produce a real slug instead of an empty string.
    const autoGenerateSlug = useCallback(() => {
        if (formData.name) {
            setFormData((prev) => ({ ...prev, slug: slugify(formData.name) }));
        }
    }, [formData.name]);

    // Profit calculations
    const profitMargin = useMemo(() => {
        if (formData.cost > 0 && formData.price > 0) {
            return ((formData.price - formData.cost) / formData.price) * 100;
        }
        return null;
    }, [formData.price, formData.cost]);

    const profitAmount = useMemo(() => {
        if (formData.cost > 0) {
            return formData.price - formData.cost;
        }
        return null;
    }, [formData.price, formData.cost]);

    const discountPercentage = useMemo(() => {
        if (formData.compare_at_price > formData.price && formData.compare_at_price > 0) {
            return Math.round((1 - formData.price / formData.compare_at_price) * 100);
        }
        return null;
    }, [formData.price, formData.compare_at_price]);

    // Variant management
    const addVariantToForm = useCallback(() => {
        setFormData((prev) => ({
            ...prev,
            variants: [
                ...prev.variants,
                { name: "", price: prev.price, cost: prev.cost, stock_quantity: 0, sku: "" },
            ],
        }));
    }, []);

    const removeVariantFromForm = useCallback((index: number) => {
        setFormData((prev) => ({
            ...prev,
            variants: prev.variants.filter((_, i) => i !== index),
        }));
    }, []);

    const updateVariantInForm = useCallback((index: number, field: keyof VariantFormData, value: string | number) => {
        setFormData((prev) => ({
            ...prev,
            variants: prev.variants.map((v, i) =>
                i === index ? { ...v, [field]: value } : v
            ),
        }));
    }, []);

    // Advanced variant option management
    const updateVariantOptions = useCallback((options: ProductOptionFormData[]) => {
        setFormData((prev) => {
            const validOptions = options.filter(o => o.name.trim() && o.values.length > 0);

            // If no current variants or all options cleared, apply directly
            if (prev.variants.length === 0 || validOptions.length === 0) {
                const newVariants = generateVariantCombinations(validOptions, prev.variants, prev.price, prev.cost);
                return { ...prev, variant_options: options, variants: newVariants };
            }

            // Calculate diff
            const diff = calculateVariantDiff(prev.variants, options, prev.price, prev.cost);

            // If nothing is being removed, apply directly
            if (diff.removed.length === 0) {
                const newVariants = generateVariantCombinations(validOptions, prev.variants, prev.price, prev.cost);
                return { ...prev, variant_options: options, variants: newVariants };
            }

            // Store diff for confirmation — don't update variants yet, only update options visually
            setPendingVariantDiff(diff);
            setPreviousOptions(prev.variant_options);
            setPendingOptions(options);
            return { ...prev, variant_options: options };
        });
    }, []);

    const updateVariantRow = useCallback((index: number, updates: Partial<VariantFormData>) => {
        setFormData((prev) => ({
            ...prev,
            variants: prev.variants.map((v, i) =>
                i === index ? { ...v, ...updates } : v
            ),
        }));
    }, []);

    const applyToAllVariants = useCallback((field: 'price' | 'cost' | 'stock_quantity', value: number) => {
        setFormData((prev) => ({
            ...prev,
            variants: prev.variants.map((v) => ({ ...v, [field]: value })),
        }));
    }, []);

    const confirmVariantChanges = useCallback(() => {
        if (!pendingOptions) return;
        setFormData((prev) => {
            const validOptions = pendingOptions.filter(o => o.name.trim() && o.values.length > 0);
            const newVariants = generateVariantCombinations(validOptions, prev.variants, prev.price, prev.cost);
            return { ...prev, variant_options: pendingOptions, variants: newVariants };
        });
        setPendingVariantDiff(null);
        setPendingOptions(null);
        setPreviousOptions(null);
    }, [pendingOptions]);

    const cancelVariantChanges = useCallback(() => {
        if (!previousOptions) return;
        // Revert options to what they were before the pending change
        setFormData((prev) => ({
            ...prev,
            variant_options: previousOptions,
        }));
        setPendingVariantDiff(null);
        setPendingOptions(null);
        setPreviousOptions(null);
    }, [previousOptions]);

    const dismissVariantDiff = useCallback(() => {
        setPendingVariantDiff(null);
        setPendingOptions(null);
    }, []);

    const bulkUpdateVariants = useCallback((indices: number[], updates: Partial<VariantFormData>) => {
        setFormData((prev) => ({
            ...prev,
            variants: prev.variants.map((v, i) =>
                indices.includes(i) ? { ...v, ...updates } : v
            ),
        }));
    }, []);

    const deleteVariants = useCallback((indices: number[]) => {
        const indexSet = new Set(indices);
        setFormData((prev) => ({
            ...prev,
            variants: prev.variants.filter((_, i) => !indexSet.has(i)),
        }));
    }, []);

    /**
     * A held «خليها الرئيسية» goes in one database step once the product saved
     * (usePhotoChanges calls this first). The editor then holds the new main
     * photo and version, so its next save neither undoes the swap nor is
     * refused as "changed elsewhere".
     */
    const swapMainPhoto = useCallback(async (imageId: string, mainUrl: string) => {
        if (!product?.id) return;
        const done = await productRepository.swapMainPhoto({ productId: product.id, imageId, mainUrl, expectedUpdatedAt: baseUpdatedAtRef.current });
        baseUpdatedAtRef.current = done.updated_at;
        initialDataRef.current = { ...initialDataRef.current, image_url: done.image_url };
        // A main photo picked while this ran is the merchant's next change: it stays.
        setFormData((current) => (current.image_url === mainUrl ? { ...current, image_url: done.image_url } : current));
        void refreshProductRows(queryClient, tenantId, [product.id]);
    }, [product?.id, queryClient, tenantId]);

    // Discard changes
    const discard = useCallback(() => {
        setFormData(initialDataRef.current);
        clearDraft();
    }, [clearDraft]);

    // Restore draft
    const handleRestoreDraft = useCallback(() => {
        const draft = restoreDraft();
        if (draft) {
            // A new product has no stock anywhere yet: the number typed is the only one there is.
            if (mode === "create") {
                setFormData(draft);
                toast.success(t("products.ed.draftRestored"));
                return;
            }
            // Stock is never restored: it moves with every order, and the
            // editor saves a changed stock as a shelf count. The draft's
            // number would overwrite today's stock.
            const loaded = initialDataRef.current;
            const loadedVariantStock = new Map(loaded.variants.flatMap((v) => (v.id ? [[v.id, v.stock_quantity] as const] : [])));
            setFormData({
                ...draft,
                stock_quantity: loaded.stock_quantity,
                variants: draft.variants.map((v) =>
                    v.id && loadedVariantStock.has(v.id) ? { ...v, stock_quantity: loadedVariantStock.get(v.id) ?? 0 } : v,
                ),
            });
            toast.success(t("products.ed.draftRestored"));
        }
    }, [restoreDraft, t, mode]);

    const dismissDraft = useCallback(() => {
        clearDraft();
    }, [clearDraft]);

    // Save related data to all subsidiary tables
    const saveRelatedData = useCallback(async (productId: string) => {
        const validOptions = formData.variant_options.filter(o => o.name.trim() && o.values.length > 0);
        // One call, one transaction: a failure leaves every table as it was.
        await productRepository.saveChildren(productId, {
            product_options: validOptions.map((o, i) => ({
                name: o.name,
                values: o.values,
                display_order: i,
                option_type: o.option_type || 'custom',
                values_metadata: o.values_metadata || null,
            })),
            product_tiered_pricing: formData.tiered_prices.map((tp) => ({
                min_quantity: tp.min_quantity,
                max_quantity: tp.max_quantity,
                price: tp.price,
            })),
            product_order_bumps: formData.order_bumps.map((b) => ({
                bump_product_id: b.bump_product_id,
                discount_percentage: b.discount_percentage,
                headline: b.headline,
                description: b.description,
                display_order: b.display_order,
                is_active: b.is_active,
            })),
            ...(canEditSuppliers && { product_suppliers: formData.suppliers.map((s) => ({
                supplier_name: s.supplier_name,
                supplier_contact: s.supplier_contact || undefined,
                supplier_email: s.supplier_email || undefined,
                lead_time_days: s.lead_time_days,
                minimum_order_quantity: s.minimum_order_quantity,
                unit_cost: s.unit_cost,
                notes: s.notes || undefined,
                is_primary: s.is_primary,
            })) }),
            product_bundle_items: formData.bundle_items.map((b) => ({
                child_product_id: b.child_product_id,
                quantity: b.quantity,
                display_order: b.display_order,
            })),
        });
        // Its own table and its own right: written only when it changed (on a new product or a copy: when set).
        const floor = formData.is_supply ? 0 : formData.floor_price;
        const savedFloor = productId === product?.id ? initialDataRef.current.floor_price : 0;
        if (tenantId && canSetFloor && floor !== savedFloor) {
            await productRepository.setFloorPrice(tenantId, productId, floor > 0 ? floor : null);
            void queryClient.invalidateQueries({ queryKey: floorPricesKey(tenantId) });
        }
    }, [formData, canEditSuppliers, canSetFloor, product?.id, tenantId, queryClient]);

    // Save
    /**
     * `afterCreate` runs once a new product exists, before its page opens: what waits beside it (picked photos, specs) goes up then.
     * It answers false when some of that did not go up.
     * `next` (new product only): stay on an empty form for the next product instead of opening the saved one,
     * unless `afterCreate` answered false: then the saved one opens, so what failed can be added there.
     */
    const save = useCallback(async (opts?: { afterCreate?: (id: string) => Promise<boolean>; next?: boolean }) => {
        setRefusal(null);
        const refuse = (field: EditorInvalidField, message: string) => {
            setRefusal({ field, message });
            // The name and price boxes say it under themselves; a toast on top only repeated it and outlived the fix.
            if (field !== "name" && field !== "price") toast.error(message);
            return false;
        };
        if (mode === "edit" && !relatedDataLoaded) {
            // Saving before the tiers, bumps and options arrive would replace
            // them with empty lists.
            toast.error(t("products.ed.err.relatedNotLoaded"));
            return false;
        }
        const empty = [
            !formData.name.trim() && { field: "name" as const, message: t("products.ed.err.name") },
            !formData.is_supply && formData.price <= 0 && { field: "price" as const, message: t("products.ed.err.price") },
        ].filter((e) => !!e);
        if (empty.length > 0) {
            // The boxes say it under themselves (no toast); the page focuses the first.
            setRefusal({ ...empty[0], also: empty.slice(1) });
            return false;
        }

        // IQD has no fractions: a decimal here would be refused by the price and
        // purchase-order functions later.
        if (
            ![formData.price, formData.cost, formData.compare_at_price].every((n) => Number.isInteger(n)) ||
            (formData.website_price != null && !Number.isInteger(formData.website_price))
        ) {
            return refuse("prices", t("products.ed.err.wholeNumbers"));
        }

        // An enabled variant sold at 0 or a fraction of a dinar cannot be bought.
        if (formData.variants.some((v) => (v.is_enabled ?? true) && (!Number.isInteger(v.price) || v.price <= 0))) {
            return refuse("variants", t("products.ed.err.variantPrice"));
        }

        // Validate SKU uniqueness format (no spaces)
        if (formData.sku && /\s/.test(formData.sku)) return refuse("sku", t("products.ed.err.sku"));

        // Validate slug format. Checked against slugify rather than an ASCII
        // pattern: slugify is Unicode-aware by design for this market, so an
        // ASCII-only rule rejected the Arabic slugs the system itself had
        // generated (رفقات, ويفر, بستاشيو…) and blocked every save on those
        // products — including edits that never touched the slug.
        if (formData.slug && !isCanonicalSlug(formData.slug)) return refuse("slug", t("products.ed.err.slug"));

        // Validate digital product fields
        if (formData.product_type === "digital") {
            if (!formData.download_url && !formData.file_size) {
                // Soft warning, not blocking
            }
        }

        // Validate tiered pricing (no overlapping ranges)
        if (formData.tiered_prices.length > 1) {
            const sorted = [...formData.tiered_prices].sort((a, b) => a.min_quantity - b.min_quantity);
            for (let i = 1; i < sorted.length; i++) {
                const prev = sorted[i - 1];
                const curr = sorted[i];
                if (prev.max_quantity !== null && curr.min_quantity <= prev.max_quantity) {
                    return refuse("tiers", t("products.ed.err.tiers"));
                }
            }
        }

        // A tier is a break for buying 2 or more at a price above 0 and below
        // the product price. Checkout charges the lower of the two, so a
        // 1-or-more tier would freeze the price and a 0 tier would sell free.
        if (formData.tiered_prices.some((tp) =>
            tp.min_quantity < 2 || tp.price <= 0 || tp.price >= formData.price
        )) {
            return refuse("tiers", t("products.ed.err.tierPrice"));
        }

        // Validate bundle has items
        if (formData.product_type === "bundle" && formData.bundle_items.length === 0) {
            return refuse("bundle", t("products.ed.err.bundle"));
        }

        // Variant SKUs are unique per store: a repeat is refused before anything is written,
        // so a save never stops half-way on the database's unique key.
        const variantSkus = formData.variants.map((v) => v.sku.trim()).filter(Boolean);
        const takenElsewhere = takenVariantSkus;
        const repeatedSku = variantSkus.find((sku, i) => variantSkus.indexOf(sku) !== i || takenElsewhere.has(sku));
        if (repeatedSku) return refuse("variants", t("products.ed.err.variantSkuTaken", { sku: repeatedSku }));

        // Validate cost is not greater than price (warning only for negative margin)
        if (formData.cost > 0 && formData.cost > formData.price && !formData.is_supply) {
            // Allow but warn
            toast.warning(t("products.ed.warn.margin"));
        }

        setSaving(true);
        // Variant writes skip their own row refresh; the product row is re-read once, below.
        let refreshRowOf: string | null = null;
        try {
            if (mode === "create") {
                const newProduct = await addProduct({
                    name: formData.name,
                    short_name: formData.short_name.trim() || null,
                    description: formData.description,
                    sku: formData.sku || undefined,
                    price: formData.price,
                    compare_at_price: formData.compare_at_price || undefined,
                    cost: formData.cost,
                    stock_quantity: formData.stock_quantity,
                    low_stock_threshold: formData.low_stock_threshold,
                    reorder_point: formData.reorder_point,
                    image_url: formData.image_url,
                    tag_color: formData.tag_color,
                    barcode: formData.barcode || undefined,
                    cost_breakdown_json: formData.cost_breakdown_json,
                    is_supply: formData.is_supply,
                    is_filler: formData.is_filler,
                    sell_unit: formData.sell_unit,
                    unit_step: formData.unit_step,
                    track_serials: formData.track_serials && !formData.sell_unit,
                    slug: formData.slug || undefined,
                    is_visible: formData.is_visible,
                    display_order: formData.display_order,
                    category_id: formData.category_id,
                    website_price: storeOverride(formData.website_price, formData.price),
                    storefront_stock: formData.storefront_stock,
                    storefront_sold_out: formData.storefront_sold_out,
                    ...boxColumns(formData),
                    ...madeToOrderColumns(formData),
                    ...giftColumns(formData),
                    ...labelColumns(formData),
                    ...ageColumns(formData),
                    short_description: formData.short_description || undefined,
                    status: formData.status,
                    product_type: formData.product_type,
                    weight: formData.weight,
                    dimensions_json: (formData.dimensions_length || formData.dimensions_width || formData.dimensions_height)
                        ? { length: formData.dimensions_length, width: formData.dimensions_width, height: formData.dimensions_height }
                        : null,
                    download_url: formData.download_url || undefined,
                    file_size: formData.file_size || undefined,
                    license_key_pattern: formData.license_key_pattern || undefined,
                    duration_minutes: formData.duration_minutes,
                    booking_enabled: formData.booking_enabled,
                    feature_cards: serializeFeatureCards(formData.feature_cards),
                    part_values: formData.part_values,
                    clip: formData.clip,
                }, NO_ROW_REFRESH);

                if (newProduct) {
                    refreshRowOf = newProduct.id;
                    try {
                        // Add variants
                        if (formData.variants.length > 0) {
                            for (const [place, variant] of formData.variants.entries()) {
                                await addVariant(newProduct.id, {
                                    name: variant.name,
                                    price: variant.price,
                                    cost: variant.cost,
                                    stock_quantity: variant.stock_quantity,
                                    sku: variant.sku.trim(),
                                    option_values: variant.option_values,
                                    image_url: variant.image_url,
                                    is_enabled: variant.is_enabled ?? true,
                                    // The store lists the sizes in the order they stand here.
                                    display_order: place,
                                }, NO_ROW_REFRESH);
                            }
                        }

                        // Save all related data
                        await saveRelatedData(newProduct.id);

                    } catch (followUpError) {
                        // The product row exists. Move to its editor so the next Save
                        // updates it instead of inserting a second copy. The "new product" draft is
                        // cleared so it cannot be restored later and saved as a duplicate.
                        console.error("Product created but follow-up save failed", followUpError);
                        clearDraft();
                        toast.error(t("products.ed.err.createPartial"));
                        await refreshProductRows(queryClient, tenantId, [newProduct.id]);
                        refreshRowOf = null;
                        router.push(`/products/${newProduct.id}/edit`);
                        return false;
                    }
                }

                const heldSent = newProduct && opts?.afterCreate ? await opts.afterCreate(newProduct.id) : true;
                clearDraft();
                // Something that waited beside it did not go up: open the new product rather than clear it away.
                if (newProduct && opts?.next && heldSent) {
                    // The form clears at once; the list row (refreshRowOf, below) and the guide catch up behind it.
                    // The next product usually sits on the same shelf: keep where it goes and whether it shows.
                    const fresh = { ...emptyForm, category_id: formData.category_id, is_visible: formData.is_visible, status: formData.status };
                    setFormData(fresh);
                    initialDataRef.current = fresh;
                    // Said in the save bar, where the click was, not in a corner toast.
                    setLastAdded((prev) => ({ id: newProduct.id, name: formData.name.trim(), count: (prev?.count ?? 0) + 1 }));
                    if (tenantId) void queryClient.invalidateQueries({ queryKey: guideShopKey(tenantId) });
                    return true;
                }
                // When something beside it failed, its own toast already says the product was added.
                if (heldSent) toast.success(t("products.created"));
                if (newProduct) {
                    // The edit page finds the product in the list: put the row there first.
                    await refreshProductRows(queryClient, tenantId, [newProduct.id]);
                    // A new shop's setup guide ticks its first product from the shop
                    // itself: read it now, so the guide moves on with the page instead
                    // of walking to «المنتجات» again until its next look (new-merchant
                    // test, 29 Nov).
                    if (tenantId) await queryClient.invalidateQueries({ queryKey: guideShopKey(tenantId) });
                    refreshRowOf = null;
                    router.push(`/products/${newProduct.id}/edit`);
                }
            } else if (product) {
                refreshRowOf = product.id;
                // Removed variants go first: one still on a purchase order is
                // refused ("in use") before anything else is written, instead
                // of stopping the save half-way.
                const keptIds = new Set(formData.variants.flatMap((v) => (v.id ? [v.id] : [])));
                const removedIds = initialDataRef.current.variants.flatMap((v) => (v.id && !keptIds.has(v.id) ? [v.id] : []));
                // A delete cannot be undone: refuse before it if someone else
                // saved this product first, the same check the update makes.
                if (removedIds.length > 0 && baseUpdatedAtRef.current) {
                    await productRepository.assertUnchanged(product.id, baseUpdatedAtRef.current);
                }
                for (const removedId of removedIds) {
                    await deleteVariant(product.id, removedId, NO_ROW_REFRESH);
                    initialDataRef.current = {
                        ...initialDataRef.current,
                        variants: initialDataRef.current.variants.filter((v) => v.id !== removedId),
                    };
                }

                const savedUpdatedAt = await updateProduct(product.id, {
                    name: formData.name,
                    short_name: formData.short_name.trim() || null,
                    description: formData.description,
                    // Cleared fields are saved as cleared (null), not skipped.
                    sku: formData.sku.trim() || null,
                    price: formData.price,
                    compare_at_price: formData.compare_at_price || null,
                    // Cost is sent only when the merchant changed it: receiving a purchase
                    // order moves cost, and a stale editor must not write the old one back.
                    ...(showCost &&
                        (initialDataRef.current.cost !== formData.cost ||
                            JSON.stringify(initialDataRef.current.cost_breakdown_json) !==
                                JSON.stringify(formData.cost_breakdown_json)) && {
                            cost: formData.cost,
                            cost_breakdown_json: formData.cost_breakdown_json,
                        }),
                    low_stock_threshold: formData.low_stock_threshold,
                    reorder_point: formData.reorder_point,
                    image_url: formData.image_url,
                    tag_color: formData.tag_color,
                    barcode: formData.barcode.trim() || null,
                    is_supply: formData.is_supply,
                    is_filler: formData.is_filler,
                    sell_unit: formData.sell_unit,
                    unit_step: formData.unit_step,
                    track_serials: formData.track_serials && !formData.sell_unit,
                    slug: formData.slug || undefined,
                    is_visible: formData.is_visible,
                    display_order: formData.display_order,
                    category_id: formData.category_id,
                    website_price: storeOverride(formData.website_price, formData.price),
                    storefront_stock: formData.storefront_stock,
                    storefront_sold_out: formData.storefront_sold_out,
                    ...boxColumns(formData),
                    ...madeToOrderColumns(formData),
                    ...giftColumns(formData),
                    ...labelColumns(formData),
                    ...ageColumns(formData),
                    short_description: formData.short_description,
                    status: formData.status,
                    product_type: formData.product_type,
                    weight: formData.weight,
                    dimensions_json: (formData.dimensions_length || formData.dimensions_width || formData.dimensions_height)
                        ? { length: formData.dimensions_length, width: formData.dimensions_width, height: formData.dimensions_height }
                        : null,
                    download_url: formData.download_url || undefined,
                    file_size: formData.file_size || undefined,
                    license_key_pattern: formData.license_key_pattern || undefined,
                    duration_minutes: formData.duration_minutes,
                    booking_enabled: formData.booking_enabled,
                    feature_cards: serializeFeatureCards(formData.feature_cards),
                    part_values: formData.part_values,
                    clip: formData.clip,
                }, { expectedUpdatedAt: baseUpdatedAtRef.current ?? undefined, refresh: false });
                baseUpdatedAtRef.current = savedUpdatedAt;

                // Stock is saved only when the merchant changed it, as a shelf
                // count applied to the current row, so orders that shipped
                // while the editor was open are not undone.
                const loaded = initialDataRef.current;
                if (loaded.stock_quantity !== formData.stock_quantity) {
                    await productRepository.setCountedStock({
                        productId: product.id,
                        counted: formData.stock_quantity,
                        notes: COUNT_NOTE.productPage,
                    });
                }
                const loadedVariantStock = new Map(
                    loaded.variants.flatMap((v) => (v.id ? [[v.id, v.stock_quantity] as const] : []))
                );

                // Handle variants. Only the variants this editor loaded (or
                // created in an earlier save) are updated, so a variant
                // someone else added meanwhile is left alone.
                const existingVariantIds = new Set(loadedVariantStock.keys());
                const savedVariants: typeof formData.variants = [];

                // Variant SKUs are unique per store and written one row at a
                // time, so a SKU moving to another row (a swap, or a freed SKU
                // given to an earlier row) would clash with its old holder.
                // Clear the old holders first; the loop then writes the final SKUs.
                const finalSkuById = new Map(formData.variants.flatMap((v) => (v.id ? [[v.id, v.sku.trim()] as const] : [])));
                const wantedSkus = new Set(formData.variants.map((v) => v.sku.trim()).filter(Boolean));
                for (const before of loaded.variants) {
                    const oldSku = before.sku.trim();
                    if (!before.id || !existingVariantIds.has(before.id) || !oldSku) continue;
                    const keepsIt = finalSkuById.get(before.id) === oldSku;
                    if (!keepsIt && wantedSkus.has(oldSku) && finalSkuById.has(before.id)) {
                        await updateVariant(product.id, before.id, { sku: "" }, NO_ROW_REFRESH);
                    }
                }

                for (const [place, variant] of formData.variants.entries()) {
                    if (variant.id && existingVariantIds.has(variant.id)) {
                        // Send only what this editor changed: resending every
                        // field would silently undo a price someone else (or
                        // Claude) set while this editor was open.
                        const before = loaded.variants.find((v) => v.id === variant.id);
                        const patch = variantChanges(before, variant, showCost);
                        if (Object.keys(patch).length > 0) {
                            await updateVariant(product.id, variant.id, patch, NO_ROW_REFRESH);
                        }
                        if (loadedVariantStock.get(variant.id) !== variant.stock_quantity) {
                            await productRepository.setCountedStock({
                                productId: product.id,
                                variantId: variant.id,
                                counted: variant.stock_quantity,
                                notes: COUNT_NOTE.productPage,
                            });
                        }
                        savedVariants.push(variant);
                    } else {
                        const created = await addVariant(product.id, {
                            name: variant.name,
                            price: variant.price,
                            cost: variant.cost,
                            stock_quantity: variant.stock_quantity,
                            sku: variant.sku.trim(),
                            option_values: variant.option_values,
                            image_url: variant.image_url,
                            is_enabled: variant.is_enabled ?? true,
                            // The store lists the sizes in the order they stand here.
                            display_order: place,
                        }, NO_ROW_REFRESH);
                        // Keep the new id, so the next save updates this
                        // variant instead of creating it again.
                        savedVariants.push({ ...variant, id: created.id });
                        // Record it now, not at the end: if a later step fails the
                        // save is retried, and without this the retry would create
                        // the same variant a second time.
                        const createdId = created.id;
                        initialDataRef.current = {
                            ...initialDataRef.current,
                            variants: [...initialDataRef.current.variants, { ...variant, id: createdId }],
                        };
                        setFormData((current) => ({
                            ...current,
                            variants: current.variants.map((v) => (v === variant ? { ...v, id: createdId } : v)),
                        }));
                    }
                }

                // Save all related data
                await saveRelatedData(product.id);


                clearDraft();
                // Update initial data ref to new saved state
                const saved = { ...formData, variants: savedVariants };
                initialDataRef.current = saved;
                // Edits typed while saving stay; only the new ids are filled in.
                setFormData((current) => ({
                    ...current,
                    variants: current.variants.map((v, i) =>
                        v.id || !savedVariants[i]?.id ? v : { ...v, id: savedVariants[i].id }
                    ),
                }));
                toast.success(t("products.updated"));
            }

            return true;
        } catch (error) {
            toast.error(t(productWriteErrorKey(error)));
            return false;
        } finally {
            setSaving(false);
            // Once per save, also after a failure half-way: the list shows what was written.
            if (refreshRowOf) void refreshAfterPriceChange(queryClient, tenantId, [refreshRowOf]);
            // The packing station and the order window ask for numbers by this list.
            if (formData.track_serials !== (product?.track_serials ?? false)) void queryClient.invalidateQueries({ queryKey: SERIAL_PRODUCTS_KEY });
        }
    }, [formData, mode, product, takenVariantSkus, addProduct, updateProduct, addVariant, updateVariant, deleteVariant, clearDraft, router, saveRelatedData, tenantId, t, showCost, relatedDataLoaded, queryClient, emptyForm]);

    // Duplicate product
    const duplicateProduct = useCallback(async () => {
        if (!product) return;
        if (!relatedDataLoaded) {
            toast.error(t("products.ed.err.relatedNotLoaded"));
            return;
        }
        setSaving(true);
        // The copy's variants skip their own row refresh; the row is re-read once at the end.
        let copyId: string | null = null;
        try {
            const newProduct = await addProduct({
                name: t("products.ed.copyOf", { name: formData.name }),
                short_name: formData.short_name.trim() ? t("products.ed.copyOf", { name: formData.short_name.trim() }) : null,
                description: formData.description,
                sku: formData.sku ? uniqueCopyValue(formData.sku, new Set(catalogue.flatMap((p) => (p.sku ? [p.sku] : [])))) : undefined,
                price: formData.price,
                compare_at_price: formData.compare_at_price || undefined,
                ...(showCost && { cost: formData.cost }),
                stock_quantity: 0,
                low_stock_threshold: formData.low_stock_threshold,
                reorder_point: formData.reorder_point,
                image_url: formData.image_url,
                tag_color: formData.tag_color,
                is_supply: formData.is_supply,
                is_filler: formData.is_filler,
                sell_unit: formData.sell_unit,
                unit_step: formData.unit_step,
                track_serials: formData.track_serials && !formData.sell_unit,
                slug: formData.slug ? uniqueCopyValue(formData.slug, new Set(catalogue.flatMap((p) => (p.slug ? [p.slug] : [])))) : undefined,
                is_visible: false,
                display_order: formData.display_order,
                category_id: formData.category_id,
                website_price: storeOverride(formData.website_price, formData.price),
                // A copy starts hidden with no stock; the store follows that until set.
                storefront_stock: null,
                storefront_sold_out: false,
                ...boxColumns(formData),
                ...madeToOrderColumns(formData),
                ...giftColumns(formData),
                    ...labelColumns(formData),
                ...ageColumns(formData),
                short_description: formData.short_description || undefined,
                status: "active" as const,
                product_type: formData.product_type,
                weight: formData.weight,
                dimensions_json: (formData.dimensions_length || formData.dimensions_width || formData.dimensions_height)
                    ? { length: formData.dimensions_length, width: formData.dimensions_width, height: formData.dimensions_height }
                    : null,
                download_url: formData.download_url || undefined,
                file_size: formData.file_size || undefined,
                license_key_pattern: formData.license_key_pattern || undefined,
                duration_minutes: formData.duration_minutes,
                booking_enabled: formData.booking_enabled,
                feature_cards: serializeFeatureCards(formData.feature_cards),
                part_values: formData.part_values,
                clip: formData.clip,
            }, NO_ROW_REFRESH);

            copyId = newProduct?.id ?? null;
            if (newProduct && formData.variants.length > 0) {
                // Variant SKUs are unique per store, like product SKUs: each copy takes a free "-copy" name.
                const takenVariantSkus = new Set(catalogue.flatMap((p) => (p.variants ?? []).flatMap((v) => (v.sku ? [v.sku] : []))));
                for (const [place, variant] of formData.variants.entries()) {
                    const copySku = variant.sku ? uniqueCopyValue(variant.sku, takenVariantSkus) : "";
                    if (copySku) takenVariantSkus.add(copySku);
                    await addVariant(newProduct.id, {
                        name: variant.name,
                        price: variant.price,
                        ...(showCost && { cost: variant.cost }),
                        stock_quantity: 0,
                        sku: copySku,
                        option_values: variant.option_values,
                        image_url: variant.image_url,
                        is_enabled: variant.is_enabled ?? true,
                        // The store lists the sizes in the order they stand here.
                        display_order: place,
                    }, NO_ROW_REFRESH);
                }
            }

            // Copy related data to the duplicate
            if (newProduct) {
                await saveRelatedData(newProduct.id);
            }

            toast.success(t("products.duplicated"));
            if (newProduct) {
                // The edit page finds the copy in the list: put its row there first.
                await refreshProductRows(queryClient, tenantId, [newProduct.id]);
                copyId = null;
                router.push(`/products/${newProduct.id}/edit`);
            }
        } catch (error) {
            toast.error(t(productWriteErrorKey(error)));
        } finally {
            setSaving(false);
            if (copyId) void refreshProductRows(queryClient, tenantId, [copyId]);
        }
    }, [formData, product, catalogue, addProduct, addVariant, router, saveRelatedData, tenantId, t, relatedDataLoaded, showCost, queryClient]);

    return {
        showCost,
        takenVariantSkus,
        canReclassifySupply,
        canEditSuppliers,
        canSetFloor,
        formData,
        setFormData,
        updateField,
        updateFields,

        // Status
        isDirty,
        changedFields,
        /** The page parts' content as last saved, so a part can say it changed. */
        savedPartValues: initialDataRef.current.part_values,
        saving,
        mode,
        refusal,
        lastAdded,

        // Actions
        save,
        discard,
        swapMainPhoto,
        autoGenerateSlug,

        // Variants (basic)
        addVariantToForm,
        removeVariantFromForm,
        updateVariantInForm,

        // Variants (advanced options)
        updateVariantOptions,
        updateVariantRow,
        applyToAllVariants,
        bulkUpdateVariants,
        deleteVariants,

        // Variant diff/confirmation
        pendingVariantDiff,
        confirmVariantChanges,
        cancelVariantChanges,
        dismissVariantDiff,

        // Calculations
        profitMargin,
        profitAmount,
        discountPercentage,

        // Draft
        hasDraft,
        handleRestoreDraft,
        dismissDraft,

        // Duplicate
        duplicateProduct,
    };
}
