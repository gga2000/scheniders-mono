// =============================================
// PRODUCT DOMAIN TYPES
// Centralized type definitions for all product-related entities
// =============================================

import type { PartValues, ProductClip, WrittenSize } from '@scheniders/shared';
import type { Order } from './order';

/** One note-highlight card on the storefront funnel PDP (products.feature_cards jsonb). */
export interface ProductFeatureCard {
    image_url?: string;
    title: string;
    body: string;
}

export interface Product {
    id: string;
    created_at: string;
    updated_at?: string;
    name: string;
    /** Internal ops name snapshotted into orders.items[].name (orders page,
     *  printing, labels, WhatsApp templates). `name` stays the customer-facing
     *  marketing title on the storefront. Falls back to `name` when empty. */
    short_name?: string | null;
    /** The short name the store's cards show; empty = `name`. */
    display_name?: string | null;
    brand?: string | null;
    /** Volume in ml, for perfume and the like. */
    size_ml?: number | null;
    description?: string;
    sku?: string | null;
    lightfunnels_aliases?: string[];
    price: number;
    compare_at_price?: number | null;
    cost?: number;
    stock_quantity: number;
    reserved_quantity: number;
    open_box_quantity: number;
    low_stock_threshold: number;
    reorder_point?: number | null;
    image_url?: string;
    tag_color?: string;
    is_archived: boolean;
    is_supply: boolean;
    /** Catalogue filler — orderable by customers, but not held in main stock.
     *  Collapsed behind a group in the order product picker so staff pick from
     *  real stock first. Independent of `is_supply` (never sellable),
     *  `is_visible` (hidden from the store) and `status`. */
    is_filler?: boolean;
    /** Sold by kg | m | l instead of the piece (@scheniders/shared sell-unit). Quantities stay whole steps of unit_step; price is one step's. */
    sell_unit?: string | null;
    unit_step?: number | null;
    /** Every piece sold gets its serial number written on the order (lib/serials/serials.ts). */
    track_serials?: boolean;
    /** 'sticker' | 'box': how a buyer checks a piece came from the shop (@scheniders/shared piece-check). */
    check_by?: string | null;
    status: 'draft' | 'active' | 'archived';
    product_type: 'physical' | 'digital' | 'service' | 'bundle';
    // Physical product fields
    weight?: number | null;
    /** The piece's own size, read and written through @scheniders/shared piece-size (readDimensions, writeDimensions). */
    dimensions_json?: Partial<WrittenSize> | { length?: number | null; width?: number | null; height?: number | null } | null;
    // Digital product fields
    download_url?: string | null;
    file_size?: string | null;
    license_key_pattern?: string | null;
    // Service product fields
    duration_minutes?: number | null;
    booking_enabled?: boolean;
    // Barcode
    barcode?: string | null;
    // Landed cost
    cost_breakdown_json?: CostBreakdown | null;
    // Storefront fields (exposed to public store)
    slug?: string | null;
    is_visible?: boolean;
    display_order?: number;
    category_id?: string | null;
    website_price?: number | null;
    // Count the public store shows and sells against; null = real stock minus reserved.
    storefront_stock?: number | null;
    // Merchant switch: true = out of stock on the public store (never set by inventory).
    storefront_sold_out?: boolean;
    // Build-your-own box: piece count (null = not a box) and the category of its pieces.
    box_slots?: number | null;
    box_category_id?: string | null;
    made_to_order?: boolean;
    lead_days_min?: number | null;
    lead_days_max?: number | null;
    /** Gift occasions this product fits (occasion_picker ids). */
    occasions?: string[];
    /** Kids: the ages it suits, whole years (both or neither). */
    age_min_years?: number | null;
    age_max_years?: number | null;
    /** Offered as an extra in the gift flow. */
    gift_addon?: boolean;
    /** Shipping label tape warnings for this product; null = follow the shop, [] = none. */
    label_warnings?: string[] | null;
    /** Shipping label rule for this product; null = follow the shop, "none" = no rule. */
    label_rule?: string | null;
    short_description?: string | null;
    // Funnel PDP note-highlight cards (products.feature_cards jsonb).
    // Rendered by the storefront pdp_direct_order section; empty/null = feature off.
    feature_cards?: ProductFeatureCard[] | null;
    /** Content of the shop's own product page parts, by part id (products.part_values jsonb). */
    part_values?: PartValues | null;
    /** The short clip that plays inside the product's photo in the store (products.clip jsonb). */
    clip?: ProductClip | null;
    // Computed fields (not in DB)
    variants?: ProductVariant[];
    /**
     * Sold in sizes: stock, reserved and open-box are the sum of the enabled
     * sizes (lib/products/size-stock.ts), and stock is changed per size.
     */
    stock_by_size?: boolean;
    /** Primary supplier first. Loaded by the list query; the Supplies tab and reorder drawer read it. */
    suppliers?: ProductSupplier[];
    times_sold?: number;
    total_revenue?: number;
    times_sold_30d?: number;
    revenue_30d?: number;
    profit_margin?: number;
    average_order_value?: number;
}

// Canonical Category type lives in @scheniders/shared.
// Re-exported here for ergonomic imports from existing product code paths.
export type {
    Category,
    CategoryStatus,
    CategoryScope,
    NavVariant,
    CategoryPageConfig,
    CategoryPageBlock,
    CategoryPageLayout,
    CategoryPageSort,
    CategoryPageFilter,
    ProductCategoryAssignment,
    CategoryRuleSource,
    Collection,
    CategoryRule,
    CategoryRuleData,
    CategoryRuleCondition,
    CategoryRuleField,
    CategoryRuleOp,
    CategoryRedirect,
    CategoryRelated,
    CategoryExperiment,
    CategoryExperimentMetrics,
} from "@scheniders/shared";
export { DEFAULT_CATEGORY_PAGE_CONFIG } from "@scheniders/shared";

export interface ProductVariant {
    id: string;
    product_id: string;
    created_at: string;
    updated_at?: string;
    name: string;
    price?: number;
    cost?: number;
    stock_quantity: number;
    reserved_quantity?: number;
    /** Open-box pile, taken down when an open-box order is confirmed. */
    open_box_quantity?: number;
    sku?: string;
    barcode?: string | null;
    option_values?: Record<string, string> | null;
    image_url?: string | null;
    is_enabled?: boolean;
    compare_at_price?: number | null;
    weight?: number | null;
    dimensions_json?: Partial<WrittenSize> | { length?: number | null; width?: number | null; height?: number | null } | null;
    low_stock_threshold?: number;
    display_order?: number;
}

export type VariantOptionType = "color" | "size" | "material" | "style" | "custom";

export interface OptionValueMetadata {
    label: string;
    hex?: string;         // for color type
    measurement?: string; // for size type
    /** A size's own outer size in cm (Showroom fit preview). */
    width_cm?: number;
    depth_cm?: number;
    height_cm?: number;
    description?: string; // for material type
}

export interface ProductOption {
    id: string;
    product_id: string;
    name: string;
    values: string[];
    values_metadata?: OptionValueMetadata[] | null;
    option_type?: VariantOptionType;
    display_order: number;
    tenant_id?: string;
    created_at: string;
}

export interface ProductPriceHistory {
    id: string;
    product_id: string;
    created_at: string;
    old_price?: number;
    new_price: number;
    changed_by?: string;
    reason?: string;
}

export interface BundleItem {
    id: string;
    product_id: string;
    child_product_id: string;
    quantity: number;
    display_order: number;
    tenant_id?: string;
    created_at: string;
    // Joined field
    child_product?: Product;
}

export interface TieredPrice {
    id?: string;
    product_id?: string;
    min_quantity: number;
    max_quantity: number | null;
    price: number;
    tenant_id?: string;
    created_at?: string;
}

export interface OrderBump {
    id?: string;
    product_id?: string;
    bump_product_id: string;
    discount_percentage: number;
    headline: string;
    description: string;
    display_order: number;
    is_active: boolean;
    tenant_id?: string;
    created_at?: string;
    // Joined field
    bump_product?: Product;
}

export interface RelatedProduct {
    id?: string;
    product_id?: string;
    related_product_id: string;
    relation_type: 'complementary' | 'similar' | 'upsell';
    display_order: number;
    tenant_id?: string;
    created_at?: string;
    // Joined field
    related_product?: Product;
}

export type RelationType = 'complementary' | 'similar' | 'upsell';

export interface ProductFeature {
    id?: string;
    product_id?: string;
    icon: string;
    title: string;
    description: string;
    display_order: number;
    tenant_id?: string;
    created_at?: string;
}

export interface ProductFaq {
    id?: string;
    product_id?: string;
    question: string;
    answer: string;
    display_order: number;
    tenant_id?: string;
    created_at?: string;
}

export interface ProductTestimonial {
    id?: string;
    product_id?: string;
    customer_name: string;
    customer_photo_url?: string | null;
    rating: number;
    quote: string;
    is_featured: boolean;
    display_order: number;
    tenant_id?: string;
    created_at?: string;
}

export interface ProductReview {
    id?: string;
    product_id?: string;
    reviewer_name: string;
    reviewer_email?: string;
    rating: number;
    title: string;
    body: string;
    status: 'pending' | 'approved' | 'rejected' | 'featured';
    is_verified_purchase: boolean;
    is_manual: boolean;
    admin_response?: string | null;
    helpful_count: number;
    tenant_id?: string;
    created_at?: string;
}

export interface InventoryHistoryEntry {
    id?: string;
    product_id?: string;
    variant_id?: string | null;
    change_type: 'received' | 'sold' | 'returned' | 'adjusted' | 'reserved' | 'quarantined' | 'count' | 'open_box_count';
    quantity_change: number;
    quantity_before: number;
    quantity_after: number;
    reference_id?: string | null;
    notes?: string | null;
    changed_by?: string | null;
    tenant_id?: string;
    created_at?: string;
}

export interface ProductSupplier {
    id?: string;
    product_id?: string;
    supplier_name: string;
    supplier_contact?: string | null;
    supplier_email?: string | null;
    lead_time_days?: number | null;
    minimum_order_quantity?: number | null;
    unit_cost?: number | null;
    notes?: string | null;
    is_primary: boolean;
    tenant_id?: string;
    created_at?: string;
}

export interface ProductActivityLog {
    id: string;
    product_id: string;
    user_id?: string | null;
    action: 'created' | 'updated' | 'status_changed' | 'price_changed' | 'image_added' | 'variant_added' | 'variant_removed' | 'inventory_adjusted' | 'published' | 'archived';
    changes_json?: Record<string, { before: unknown; after: unknown }> | null;
    tenant_id?: string;
    created_at: string;
}

export type InventoryChangeType = 'received' | 'sold' | 'returned' | 'adjusted' | 'reserved' | 'quarantined';

export type ProductType = 'physical' | 'digital' | 'service' | 'bundle';

export type StockStatus = 'in_stock' | 'low_stock' | 'out_of_stock';

// =============================================
// PHASE 5: Product Information Types
// =============================================

export interface CostBreakdown {
    supplier_cost: number;
    shipping: number;
    customs: number;
    handling: number;
    other: number;
}

export interface StorageLocation {
    id: string;
    tenant_id: string;
    name: string;
    code: string;
    type: 'warehouse' | 'zone' | 'aisle' | 'shelf' | 'bin';
    parent_id?: string | null;
    description?: string | null;
    capacity?: number | null;
    created_at: string;
}

export interface ProductStorage {
    id: string;
    product_id: string;
    variant_id?: string | null;
    location_id: string;
    quantity: number;
    tenant_id: string;
    updated_at: string;
    // Joined
    storage_locations?: StorageLocation;
}

export interface ProductBatch {
    id: string;
    product_id: string;
    variant_id?: string | null;
    batch_number: string;
    expiry_date?: string | null;
    quantity: number;
    cost_per_unit?: number | null;
    received_at: string;
    notes?: string | null;
    status: 'active' | 'expired' | 'written_off';
    tenant_id: string;
    created_at: string;
}

export interface ProductTag {
    id: string;
    tenant_id: string;
    name: string;
    color: string;
    created_at: string;
}

export interface ProductTagAssignment {
    product_id: string;
    tag_id: string;
    product_tags?: ProductTag;
}

export interface SmartCollection {
    id: string;
    tenant_id: string;
    name: string;
    description?: string | null;
    rules_json: CollectionRule[];
    is_active: boolean;
    created_at: string;
}

export interface CollectionRule {
    field: string;
    operator: string;
    value: string | number | boolean;
    value2?: number;
    conjunction: 'and' | 'or';
}

export type StorageLocationType = 'warehouse' | 'zone' | 'aisle' | 'shelf' | 'bin';

export type BatchStatus = 'active' | 'expired' | 'written_off';

// =============================================
// PHASE 6: Inventory Operations Types
// =============================================

export type PurchaseOrderStatus = 'draft' | 'sent' | 'confirmed' | 'partial' | 'received' | 'cancelled';

export interface PurchaseOrder {
    id: string;
    tenant_id: string;
    po_number: string;
    supplier_name: string;
    supplier_contact?: string | null;
    supplier_email?: string | null;
    status: PurchaseOrderStatus;
    total_cost: number;
    notes?: string | null;
    expected_date?: string | null;
    sent_at?: string | null;
    received_at?: string | null;
    created_by?: string | null;
    created_at: string;
    updated_at: string;
    // Joined
    items?: PurchaseOrderItem[];
}

export interface PurchaseOrderItem {
    id: string;
    po_id: string;
    product_id: string;
    variant_id?: string | null;
    product_name: string;
    variant_name?: string | null;
    sku?: string | null;
    quantity_ordered: number;
    quantity_received: number;
    unit_cost: number;
    notes?: string | null;
    created_at: string;
    // Computed
    total_cost?: number;
    // Joined
    product?: Product;
}

export type StockTakeStatus = 'in_progress' | 'completed' | 'cancelled';

export interface StockTake {
    id: string;
    tenant_id: string;
    name: string;
    status: StockTakeStatus;
    started_by?: string | null;
    completed_at?: string | null;
    notes?: string | null;
    total_counted: number;
    total_variance: number;
    variance_value: number;
    created_at: string;
    updated_at: string;
    // Joined
    items?: StockTakeItem[];
}

export interface StockTakeItem {
    id: string;
    stock_take_id: string;
    product_id: string;
    variant_id?: string | null;
    location_id?: string | null;
    expected_quantity: number;
    counted_quantity?: number | null;
    variance?: number | null;
    reason?: string | null;
    counted_at?: string | null;
    created_at: string;
    // Joined
    product?: Product;
}

export type InventoryAlertType = 'stockout' | 'low_stock' | 'overstock' | 'expiring' | 'dead_stock' | 'po_due';

export interface InventoryAlert {
    id: string;
    tenant_id: string;
    product_id?: string | null;
    alert_type: InventoryAlertType;
    message: string;
    is_read: boolean;
    is_dismissed: boolean;
    snoozed_until?: string | null;
    metadata_json?: Record<string, any> | null;
    created_at: string;
    // Joined
    product?: Product;
}

export type ShrinkageType = 'shrinkage_damaged' | 'shrinkage_stolen' | 'shrinkage_expired' | 'shrinkage_other';

export type ExtendedInventoryChangeType = InventoryChangeType | ShrinkageType | 'transfer' | 'stock_take';

/**
 * What is free to sell: on the shelf minus reserved. Not clamped: below zero is
 * an oversell, and every Products view shows it as Orders does (−N), never as 0.
 */
export function getAvailableStock(product: Pick<Product, "stock_quantity" | "reserved_quantity">): number {
    return product.stock_quantity - (product.reserved_quantity || 0);
}

/** A stock count as merchants read it: an oversell keeps its sign, as a true minus («−55»). */
export function formatStockCount(count: number): string {
    return count < 0 ? `−${Math.abs(count)}` : String(count);
}

export function getStockStatus(product: Product): StockStatus {
    const available = getAvailableStock(product);
    if (available <= 0) return 'out_of_stock';
    if (available <= product.low_stock_threshold) return 'low_stock';
    return 'in_stock';
}
