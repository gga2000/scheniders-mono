import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { ORDER_CATALOGUE_MAX_LINES, orderCatalogue, type CatalogueLine, type CatalogueProduct } from "@/lib/orders/order-catalogue";

/** A numeric column: a number, or text when PostgREST keeps the precision. */
const amount = z.union([z.number(), z.string().trim().regex(/^-?\d+(\.\d+)?$/).transform(Number)]);

const VariantRow = z.object({
    id: z.string(),
    name: z.string(),
    price: amount.nullable().optional(),
    image_url: z.string().nullable().optional(),
    is_enabled: z.boolean().nullable().optional(),
    display_order: z.number().nullable().optional(),
    created_at: z.string().nullable().optional(),
});

const ProductRow = z.object({
    id: z.string(),
    name: z.string(),
    short_name: z.string().nullable().optional(),
    price: amount,
    image_url: z.string().nullable().optional(),
    tag_color: z.string().nullable().optional(),
    is_archived: z.boolean().nullable().optional(),
    is_supply: z.boolean().nullable().optional(),
    is_filler: z.boolean().nullable().optional(),
    variants: z.array(VariantRow).nullable().optional(),
});

/**
 * Named columns only, and no cost: members may not read the cost columns
 * (lib/repositories/product-columns.ts), and a reader never needs them.
 */
const CATALOGUE_COLUMNS =
    "id, name, short_name, price, image_url, tag_color, is_archived, is_supply, is_filler, variants:product_variants(id, name, price, image_url, is_enabled, display_order, created_at)";

/**
 * The store's products for a chat screenshot read, as New Order's picker
 * offers them (lib/orders/order-catalogue.ts): active, not supplies, real
 * stock before filler, newest first like the products list, one line per size
 * or colour, at most ORDER_CATALOGUE_MAX_LINES lines.
 *
 * `db` is the caller's own client (their access token), so the database's row
 * rules apply on top of the filter and a member reads exactly the products
 * their picker shows. `tenantId` is the store their session belongs to, never
 * a value from the request. Throws when the products cannot be read.
 */
export async function loadShopCatalogue(db: SupabaseClient, tenantId: string): Promise<CatalogueLine[]> {
    const { data, error } = await db
        .from("products")
        .select(CATALOGUE_COLUMNS)
        .eq("tenant_id", tenantId)
        .not("is_archived", "is", true)
        .eq("is_supply", false)
        .order("is_filler", { ascending: true })
        .order("created_at", { ascending: false })
        .order("id")
        // Each product makes at least one line, so more rows could never be shown.
        .limit(ORDER_CATALOGUE_MAX_LINES);
    if (error) throw error;
    const products = (data ?? []).flatMap((row: unknown): CatalogueProduct[] => {
        const parsed = ProductRow.safeParse(row);
        return parsed.success ? [parsed.data] : [];
    });
    return orderCatalogue(products);
}
