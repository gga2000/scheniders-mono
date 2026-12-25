import { parseProductClip } from "@scheniders/shared";

/**
 * What a vault restore may write into `products` and `customer_metadata`.
 *
 * The restore runs with the service role, so these lists are the whole write
 * boundary: a column that is not named here is never written, whatever the
 * backup file carries. Cost is left out on purpose (it lives behind the
 * product cost RPCs and a backup row may hold a stale or hidden value).
 * Stock counts are restored from the file for every product, existing or new:
 * the store owner chose that over keeping live counts, accepting that sales
 * since the backup are not reflected until stock is recounted.
 */

/** Written for every restored product. */
export const PRODUCT_RESTORE_COLUMNS: readonly string[] = [
    "id", "name", "description", "short_description", "price", "compare_at_price", "website_price",
    "low_stock_threshold", "reorder_point", "image_url", "gallery_urls", "feature_cards", "is_archived",
    "status", "status_before_archive", "tag_color", "sku", "barcode", "slug", "is_visible", "display_order",
    "category_id", "lightfunnels_aliases", "is_supply", "product_type", "weight", "dimensions_json",
    "duration_minutes", "booking_enabled", "download_url", "file_size", "license_key_pattern",
    "short_name", "bestseller_rank", "is_filler", "sell_unit", "unit_step", "track_serials", "check_by", "brand", "size_ml", "display_name", "gender", "created_at",
    "stock_quantity", "open_box_quantity", "storefront_stock", "storefront_sold_out",
    "box_slots", "box_category_id", "made_to_order", "lead_days_min", "lead_days_max", "occasions", "gift_addon",
    "age_min_years", "age_max_years", "label_warnings", "label_rule", "part_values", "scent_notes", "clip",
];

export const CUSTOMER_RESTORE_COLUMNS: readonly string[] = [
    "customer_phone", "birthday", "manual_status", "ai_summary", "ai_summary_generated_at", "created_at",
];

/**
 * The smaller tables a vault carries beside products, customers and orders.
 * Each has its own column list for the same reason as above: a column that is
 * not named is never written. Foreign keys that must point into the same
 * store (category parent, assignment tag, expense order, note author) are
 * checked by the restore action, not here.
 */
export const EXTRA_TABLES = ["categories", "expenses", "customer_tags", "customer_tag_assignments", "customer_notes"] as const;
export type ExtraTable = (typeof EXTRA_TABLES)[number];

/** `parent_id` is set in a second pass, after every category of the file exists. `brand_id` is not restored. */
export const EXTRA_RESTORE_COLUMNS: Record<ExtraTable, readonly string[]> = {
    categories: [
        "id", "name", "slug", "description", "image_url", "display_order", "is_visible", "created_at", "status",
        "published_at", "unpublish_at", "archived_at", "banner_url", "accent_color", "icon", "name_ar", "name_en",
        "description_ar", "description_en", "meta_title", "meta_description", "og_image_url", "canonical_url",
        "show_in_main_nav", "show_in_mega_menu", "show_in_mobile_drawer", "nav_variant", "page_config",
        "page_config_draft", "landing_page_url", "scope",
    ],
    expenses: ["id", "expense_date", "category", "description", "amount", "order_id", "notes", "is_recurring", "recurring_period", "created_at"],
    customer_tags: ["id", "name", "color", "created_at"],
    customer_tag_assignments: ["id", "customer_phone", "tag_id", "created_at"],
    customer_notes: ["id", "customer_phone", "note", "created_at", "created_by"],
};

/**
 * What hangs on a product: its options, its sizes and colours with their
 * stock, its gallery, its extra categories and its specs. They travel with the
 * products of a backup, not with the extras. A size's cost and reserved count
 * are left out for the same reason as the product's.
 */
export const PRODUCT_PART_TABLES = ["product_options", "product_variants", "product_images", "product_categories", "product_attribute_values"] as const;
export type ProductPartTable = (typeof PRODUCT_PART_TABLES)[number];

export const PRODUCT_PART_RESTORE_COLUMNS: Record<ProductPartTable, readonly string[]> = {
    product_options: ["id", "product_id", "name", "values", "values_metadata", "option_type", "display_order", "created_at"],
    product_variants: [
        "id", "product_id", "created_at", "name", "price", "stock_quantity", "sku", "compare_at_price", "weight", "dimensions_json",
        "barcode", "low_stock_threshold", "display_order", "option_values", "image_url", "is_enabled", "open_box_quantity",
    ],
    product_images: ["id", "product_id", "image_url", "alt_text", "display_order", "created_at"],
    // The link's own id and the automatic rule that made it are not kept: a product and a category meet once.
    product_categories: ["product_id", "category_id", "is_primary", "is_featured", "featured_order", "source", "created_at"],
    product_attribute_values: ["product_id", "attribute_def_id", "value", "created_at"],
};

/**
 * What makes two rows of one product the same thing. Saving a product gives its
 * options new ids, so a row is matched on this too: a restore must not leave
 * a product with the size option twice.
 */
export const PRODUCT_PART_SAME: Record<ProductPartTable, string> = {
    product_options: "name",
    product_variants: "name",
    product_images: "image_url",
    product_categories: "category_id",
    product_attribute_values: "attribute_def_id",
};

/** Order the extras go back in: categories before products, tags before their assignments, orders before expenses. */
export const EXTRAS_BEFORE_PRODUCTS: readonly ExtraTable[] = ["categories"];
export const EXTRAS_AFTER_CUSTOMERS: readonly ExtraTable[] = ["customer_tags", "customer_tag_assignments", "customer_notes"];
export const EXTRAS_AFTER_ORDERS: readonly ExtraTable[] = ["expenses"];

function pick(row: Record<string, unknown>, columns: readonly string[]): Record<string, unknown> {
    const picked: Record<string, unknown> = {};
    for (const name of columns) {
        if (name in row) picked[name] = row[name];
    }
    return picked;
}

export function pickProductWrite(row: Record<string, unknown>, tenantId: string): Record<string, unknown> {
    const write = { ...pick(row, PRODUCT_RESTORE_COLUMNS), tenant_id: tenantId };
    if (!("clip" in write)) return write;
    // The database refuses a clip from outside the shop's own folder (products_clip_chk),
    // and with it the whole batch: a product from another store's backup comes back without one.
    const clip = parseProductClip(write.clip);
    return { ...write, clip: clip?.path.startsWith(`${tenantId}/`) ? clip : null };
}

export function pickCustomerWrite(row: Record<string, unknown>, tenantId: string): Record<string, unknown> {
    return { ...pick(row, CUSTOMER_RESTORE_COLUMNS), tenant_id: tenantId };
}

export function pickExtraWrite(table: ExtraTable, row: Record<string, unknown>, tenantId: string): Record<string, unknown> {
    return { ...pick(row, EXTRA_RESTORE_COLUMNS[table]), tenant_id: tenantId };
}

export function pickProductPartWrite(table: ProductPartTable, row: Record<string, unknown>, tenantId: string): Record<string, unknown> {
    return { ...pick(row, PRODUCT_PART_RESTORE_COLUMNS[table]), tenant_id: tenantId };
}

/** Rows per restore call; server action bodies are capped at 1 MB. */
export const RESTORE_ROWS_BATCH_SIZE = 100;
