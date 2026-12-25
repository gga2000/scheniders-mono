import type { SupabaseClient } from "@supabase/supabase-js";
import type { Json } from "@scheniders/supabase";
import type { Database } from "@scheniders/supabase/database.types";
import { fetchAllPages } from "@/lib/repositories/fetch-all-pages";
import { PRODUCT_WITH_VARIANTS_COLUMNS } from "@/lib/repositories/product-columns";
import { withSizeStock } from "@/lib/products/size-stock";
import type { Category, CategoryStatus, Product } from "@/types/product";

/*
 * What the Products page opens with, read by its hooks in the browser and by
 * the first-load read on the server (lib/boot/read.ts), each under the same key.
 * Every read runs under RLS and names the shop.
 */

// ── The products ────────────────────────────────────────────────────

/** One tenant's list; a member of two stores never sees the other's cache. */
export const productListKey = (tenantId: string | null) => ["products", "list", tenantId] as const;

export type ProductCostRow = { product_id: string; variant_id: string | null; cost: number | null; cost_breakdown_json: Json | null };

export function costMaps(rows: ProductCostRow[]) {
    const productCost = new Map<string, { cost: number | null; cost_breakdown_json: Json | null }>();
    const variantCost = new Map<string, number | null>();
    for (const row of rows) {
        if (row.variant_id) variantCost.set(row.variant_id, row.cost);
        else productCost.set(row.product_id, { cost: row.cost, cost_breakdown_json: row.cost_breakdown_json });
    }
    return { productCost, variantCost };
}

/** Joins the cost rows (what this member may see) onto product rows, and reads a sized product's stock from its sizes. */
export function withCosts(rows: Product[], costs: ProductCostRow[]): Product[] {
    const { productCost, variantCost } = costMaps(costs);
    return rows.map((product) =>
        withSizeStock({
            ...product,
            cost: productCost.get(product.id)?.cost ?? null,
            cost_breakdown_json: productCost.get(product.id)?.cost_breakdown_json ?? null,
            variants: (product.variants ?? []).map((variant) => ({
                ...variant,
                cost: variantCost.get(variant.id) ?? null,
            })),
        } as Product),
    );
}

const productPage = (client: SupabaseClient, tenantId: string, from: number, to: number) =>
    client
        .from("products")
        .select(PRODUCT_WITH_VARIANTS_COLUMNS)
        .eq("tenant_id", tenantId)
        .order("created_at", { ascending: false })
        .order("id")
        .range(from, to);

// Cost is not a readable column: product_costs returns it, and only
// what this member may see (everything for admins, supplies only
// for other editors, nothing otherwise).
const readCosts = (client: SupabaseClient, tenantId: string) =>
    fetchAllPages<ProductCostRow>((from, to) =>
        // The functions have no ORDER BY: a stable order keeps pages from skipping or repeating rows.
        client.rpc("product_costs", { p_tenant_id: tenantId }).order("product_id").order("variant_id").range(from, to),
    );

/** The tenant's products with variants, newest first. Every read is paged: the API silently stops at 1000 rows. */
export async function readProducts(client: SupabaseClient, tenantId: string): Promise<Product[]> {
    const [rows, costs] = await Promise.all([
        fetchAllPages<Product>((from, to) => productPage(client, tenantId, from, to)),
        readCosts(client, tenantId),
    ]);
    return withCosts(rows, costs);
}

/** The most products the first-load answer carries: more would hold up who is signed in, which travels with them. */
export const FIRST_LOAD_PRODUCTS = 300;

/** The same list for the first-load answer. Throws for a bigger catalogue, which the page then reads itself. */
export async function readProductsForFirstLoad(client: SupabaseClient, tenantId: string): Promise<Product[]> {
    const { data, error } = await productPage(client, tenantId, 0, FIRST_LOAD_PRODUCTS);
    if (error) throw error;
    const rows = (data ?? []) as unknown as Product[];
    if (rows.length > FIRST_LOAD_PRODUCTS) throw new Error(`more than ${FIRST_LOAD_PRODUCTS} products`);
    return withCosts(rows, await readCosts(client, tenantId));
}

// ── What each sold ──────────────────────────────────────────────────

export interface ProductSales {
    /** Units sold on delivered orders, net of delivered refunds. */
    timesSold: number;
    /** IQD earned on delivered orders, net of delivered refunds. */
    totalRevenue: number;
    /** Revenue per delivered order that carried the product, whole IQD. */
    averageOrderValue: number;
    timesSold30d: number;
    revenue30d: number;
}

export type ProductSalesRow = Database["public"]["Functions"]["get_product_sales"]["Returns"][number];

export const productSalesKey = (tenantId: string | null | undefined) => ["products", "sales", tenantId] as const;

/** Kept as rows, not a Map: the first-load answer travels as JSON. */
export function readProductSales(client: SupabaseClient, tenantId: string): Promise<ProductSalesRow[]> {
    // The API answers 1,000 rows at most: a shop with more products sold is read in pages.
    return fetchAllPages<ProductSalesRow>((from, to) =>
        client.rpc("get_product_sales", { p_tenant_id: tenantId }).order("product_id").range(from, to),
    );
}

export function salesByProduct(rows: readonly ProductSalesRow[]): ReadonlyMap<string, ProductSales> {
    return new Map(rows.map((row) => {
        const totalRevenue = Number(row.revenue) || 0;
        const orders = Number(row.order_count) || 0;
        return [row.product_id, {
            timesSold: Number(row.units_sold) || 0,
            totalRevenue,
            averageOrderValue: orders > 0 ? Math.round(totalRevenue / orders) : 0,
            timesSold30d: Number(row.units_sold_30d) || 0,
            revenue30d: Number(row.revenue_30d) || 0,
        }];
    }));
}

const SOLD_NOTHING: ProductSales = { timesSold: 0, totalRevenue: 0, averageOrderValue: 0, timesSold30d: 0, revenue30d: 0 };

/** Products with what each sold. `loaded`: the sales are in, so a product missing from them sold nothing. */
export function withSales(products: readonly Product[], sales: ReadonlyMap<string, ProductSales>, loaded: boolean) {
    return products.map((product) => {
        const sold = sales.get(product.id) ?? SOLD_NOTHING;
        const profitMargin = product.cost && product.price > 0
            ? ((product.price - product.cost) / product.price) * 100
            : undefined;
        return {
            ...product,
            times_sold: sold.timesSold,
            total_revenue: sold.totalRevenue,
            average_order_value: sold.averageOrderValue,
            // Left out until sales load, so no screen reads "not loaded" as "did not sell".
            times_sold_30d: loaded ? sold.timesSold30d : undefined,
            revenue_30d: loaded ? sold.revenue30d : undefined,
            profit_margin: profitMargin,
        };
    });
}

// ── The shop's categories ───────────────────────────────────────────

export interface CategoriesFilters {
    includeArchived?: boolean;
    statuses?: CategoryStatus[];
}

export const categoryListKey = (filters: CategoriesFilters, tenantId: string | null) => ["categories", "list", filters, tenantId] as const;

export async function readCategories(client: SupabaseClient, tenantId: string, filters: CategoriesFilters = {}): Promise<Category[]> {
    let query = client
        .from("categories")
        .select("*")
        .eq("tenant_id", tenantId)
        .order("display_order", { ascending: true })
        .order("name", { ascending: true });

    if (filters.statuses && filters.statuses.length > 0) {
        query = query.in("status", filters.statuses);
    } else if (!filters.includeArchived) {
        query = query.neq("status", "archived");
    }

    const { data, error } = await query;
    if (error) throw error;
    return (data || []) as unknown as Category[];
}
