import { insertOnce } from "@/lib/insert-once";
import { supabase } from "@/lib/supabase";
import { withRetry, NonRetryableError } from "./with-retry";
import type { Product, ProductSupplier, ProductVariant, ProductPriceHistory } from "@/types/product";
import { diag } from "@/lib/diag";
import type { Json } from "@scheniders/supabase";
import { fetchAllPages } from "./fetch-all-pages";
import type { CostRise, PriceRaise } from "@/lib/products/cost-rise";
import type { SheetRow } from "@/lib/products/sheet-model";
import { withSizeStock } from "@/lib/products/size-stock";
import { PRODUCT_DETAIL_COLUMNS, PRODUCT_READ_COLUMNS, PRODUCT_WITH_VARIANTS_COLUMNS, VARIANT_READ_COLUMNS, SUPPLIER_READ_COLUMNS } from "./product-columns";

/**
 * Stock is never part of a generic update. A product edit carries the stock it
 * loaded, which can be minutes old; writing it back would undo every order
 * that shipped since. Stock moves through adjustStock (a delta) or
 * setCountedStock / setCountedOpenBox (shelf counts), applied to the row's current value.
 */
/** A product to insert: only name and price are required, the database defaults the rest. */
export type NewProduct = Partial<Omit<Product, "id" | "created_at" | "updated_at" | "variants">> & Pick<Product, "name" | "price">;

export type ProductUpdate = Omit<Partial<Product>, "stock_quantity">;
export type VariantUpdate = Omit<Partial<ProductVariant>, "stock_quantity">;

/** A product as the top-bar search lists it. */
export type ProductSearchMatch = Pick<Product, "id" | "name" | "price"> &
    Partial<Pick<Product, "image_url" | "stock_quantity" | "reserved_quantity" | "is_visible" | "is_archived" | "is_supply" | "sell_unit">>;

/**
 * The rows that replace a product's extras, by table. A table that is left out
 * is not touched; an empty array clears it.
 */
export interface ProductChildren {
    product_options?: { name: string; values: string[]; display_order: number; option_type: string; values_metadata: unknown }[];
    product_tiered_pricing?: { min_quantity: number; max_quantity: number | null; price: number }[];
    product_order_bumps?: { bump_product_id: string; discount_percentage: number; headline?: string | null; description?: string | null; display_order: number; is_active: boolean }[];
    product_suppliers?: { supplier_name: string; supplier_contact?: string; supplier_email?: string; lead_time_days?: number | null; minimum_order_quantity?: number | null; unit_cost?: number | null; notes?: string; is_primary: boolean }[];
    product_bundle_items?: { child_product_id: string; quantity: number; display_order: number }[];
}

/**
 * A product write that RLS filtered out. Postgres reports an UPDATE or DELETE
 * whose rows the policy hides as "0 rows affected", not as an error, so a
 * write the user's role may not make would otherwise look like a success.
 */
export class ProductWriteDeniedError extends NonRetryableError {
    constructor(operation: string) {
        super(`${operation}: no row was changed (not permitted for this role)`);
        this.name = "ProductWriteDeniedError";
    }
}

/** Stock in a generic update is a programming error, not a value to drop. */
function assertNoStock(operation: string, data: object): void {
    if ("stock_quantity" in data) {
        throw new NonRetryableError(`${operation}: stock_quantity must be written with adjustStock or setCountedStock`);
    }
}

/**
 * The product's details changed after the editor loaded it (another tab, a
 * teammate, Claude). Saving would silently undo their change.
 */
export class ProductChangedElsewhereError extends NonRetryableError {
    constructor() {
        super("product changed since it was loaded");
        this.name = "ProductChangedElsewhereError";
    }
}

/**
 * Inserts and the guarded update run once. withRetry's timeout does not abort
 * the request, so a retry after a slow-but-successful attempt would insert a
 * second row, or report "changed elsewhere" against its own write.
 */
const WRITE_ONCE = { maxRetries: 0 } as const;

/** Postgres insufficient_privilege: the database function refused the caller. */
const INSUFFICIENT_PRIVILEGE = "42501";

function assertChanged(operation: string, rows: unknown[] | null, expected: number): void {
    if ((rows?.length ?? 0) < expected) throw new ProductWriteDeniedError(operation);
}

type ProductCostRow = { product_id: string; variant_id: string | null; cost: number | null; cost_breakdown_json: Json | null };

function costMaps(rows: ProductCostRow[]) {
    const productCost = new Map<string, { cost: number | null; cost_breakdown_json: Json | null }>();
    const variantCost = new Map<string, number | null>();
    for (const row of rows) {
        if (row.variant_id) variantCost.set(row.variant_id, row.cost);
        else productCost.set(row.product_id, { cost: row.cost, cost_breakdown_json: row.cost_breakdown_json });
    }
    return { productCost, variantCost };
}

/** Joins the cost rows (what this member may see) onto product rows, and reads a sized product's stock from its sizes. */
function withCosts(rows: Product[], costs: ProductCostRow[]): Product[] {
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

/** Rows of per-product history the editor loads (newest first). */
const HISTORY_LIMIT = 300;
/** Ids per product_costs_for call (keeps the request small); each call is also paged. */
const COST_ID_BATCH = 200;

/**
 * Cost rows (product and variant) for these products, batched by id and paged
 * within each batch: a product with many variants cannot push a batch past the
 * API's 1,000-row cap and silently drop costs.
 */
async function fetchCostRowsFor(tenantId: string, ids: string[]): Promise<ProductCostRow[]> {
    const rows: ProductCostRow[] = [];
    for (let i = 0; i < ids.length; i += COST_ID_BATCH) {
        const batch = ids.slice(i, i + COST_ID_BATCH);
        rows.push(
            ...(await fetchAllPages<ProductCostRow>((from, to) =>
                supabase
                    .rpc("product_costs_for", { p_tenant_id: tenantId, p_product_ids: batch })
                    .order("product_id")
                    .order("variant_id")
                    .range(from, to),
            )),
        );
    }
    return rows;
}

/**
 * Bulk archive / restore / show / hide / move in one database statement, so a
 * failure never leaves half the selection changed. The ids travel in the POST
 * body, not the URL, so a large selection needs no chunking.
 */
export type BulkProductFields = {
    is_archived?: boolean;
    is_visible?: boolean;
    category_id?: string | null;
    reorder_point?: number | null;
};

async function setProductFields(
    op: string,
    ids: string[],
    fields: BulkProductFields,
): Promise<void> {
    const { error } = await supabase.rpc("bulk_set_product_fields", { p_ids: ids, p_fields: fields });
    if (error?.code === INSUFFICIENT_PRIVILEGE) throw new ProductWriteDeniedError(op);
    if (error) throw error;
}

/** One product's part of set_product_prices; what is left out stays as it is. */
interface PriceChange {
    id: string;
    price: number;
    /** The price this one replaces: refused (PT409) when someone changed it meanwhile. */
    expected_price?: number;
    set_compare_at: boolean;
    compare_at_price: number | null;
    set_website?: boolean;
    website_price?: number | null;
    /** Every size stands at the product's price and moves with it (lib/products/size-price.ts). */
    with_sizes: boolean;
}

/** New prices in one database transaction, all of them or none; the price history keeps `reason`. */
async function setProductPrices(op: string, reason: string, changes: PriceChange[]): Promise<void> {
    return withRetry(op, async () => {
        const { error } = await supabase.rpc("set_product_prices", { p_changes: changes.map((change) => ({ ...change })), p_reason: reason });
        if (error?.code === INSUFFICIENT_PRIVILEGE) throw new ProductWriteDeniedError(op);
        if (error) throw error;
    }, WRITE_ONCE);
}

/** The fields the catalogue list leaves out; see PRODUCT_DETAIL_FIELDS. */
export type ProductDetails = Pick<Product, "description" | "dimensions_json" | "feature_cards" | "part_values" | "clip">;
type ProductDetailsRow = ProductDetails & { id: string };
const DETAIL_ID_CHUNK = 200;

/**
 * ProductRepository — Centralized data access for products.
 */
export const productRepository = {
    /** Fetch the tenant's products with variants, newest first. */
    async findAll(tenantId: string): Promise<Product[]> {
        // No whole-call timeout or retry here: the catalogue is read in pages and
        // a single 15 s budget over all of them aborts a large store mid-download
        // while the requests keep running. A failed read is retried by the
        // query layer, page by page being the unit of work.
        return (async () => {
            const _t = performance.now();
            diag.log(`[Diag:ProductRepo] findAll query START`);

            // Cost is not a readable column: product_costs returns it, and only
            // what this member may see (everything for admins, supplies only
            // for other editors, nothing otherwise).
            // Every read is paged: the API silently stops at 1000 rows.
            const [data, costs] = await Promise.all([
                fetchAllPages<Product>((from, to) =>
                    supabase
                        .from("products")
                        .select(PRODUCT_WITH_VARIANTS_COLUMNS)
                        .eq("tenant_id", tenantId)
                        .order("created_at", { ascending: false })
                        .order("id")
                        .range(from, to),
                ),
                fetchAllPages<ProductCostRow>((from, to) =>
                    // The functions have no ORDER BY: a stable order keeps pages from skipping or repeating rows.
                    supabase.rpc("product_costs", { p_tenant_id: tenantId }).order("product_id").order("variant_id").range(from, to),
                ),
            ]);

            diag.log(`[Diag:ProductRepo] findAll query DONE took=${(performance.now() - _t).toFixed(1)}ms rows=${data.length}`);
            return withCosts(data, costs);
        })();
    },

    /**
     * These products in exactly the shape findAll returns; a product that is
     * gone (deleted, or no longer readable) is left out. After an edit the list
     * is patched with these rows instead of re-downloading the whole catalogue,
     * and only their costs are read.
     */
    async findManyForList(tenantId: string, ids: string[]): Promise<Product[]> {
        if (ids.length === 0) return [];
        return withRetry('productRepository.findManyForList', async () => {
            const [{ data, error }, costs] = await Promise.all([
                supabase
                    .from("products")
                    .select(PRODUCT_WITH_VARIANTS_COLUMNS)
                    .eq("tenant_id", tenantId)
                    .in("id", ids),
                fetchCostRowsFor(tenantId, ids),
            ]);
            if (error) throw error;
            return withCosts((data ?? []) as Product[], costs);
        });
    },

    /**
     * The detail fields the list leaves out (description, dimensions, note
     * cards), by product id: for one product's page, a copy, or the rows an
     * export writes, not on every list load.
     */
    async findDetails(tenantId: string, ids: string[]): Promise<Map<string, ProductDetails>> {
        const unique = [...new Set(ids)];
        if (unique.length === 0) return new Map();
        const rows: ProductDetailsRow[] = [];
        // PostgREST puts `in` lists in the URL: keep each request short. Each
        // chunk has its own retry budget, so a long export never restarts.
        for (let i = 0; i < unique.length; i += DETAIL_ID_CHUNK) {
            const chunk = unique.slice(i, i + DETAIL_ID_CHUNK);
            rows.push(...(await withRetry('productRepository.findDetails', async () => {
                const { data, error } = await supabase
                    .from("products")
                    .select(PRODUCT_DETAIL_COLUMNS)
                    .eq("tenant_id", tenantId)
                    .in("id", chunk);
                if (error) throw error;
                return (data ?? []) as ProductDetailsRow[];
            })));
        }
        return new Map(rows.map(({ id, ...details }) => [id, details]));
    },

    /**
     * Supplier links by product id, primary first. Kept out of findAll so the
     * product list (re-read after every edit) stays light: only the Supplies tab
     * and the reorder drawer need them. unit_cost comes from supplier_unit_costs
     * and is null for a member who may not see cost.
     */
    async findSupplierLinks(tenantId: string): Promise<Map<string, ProductSupplier[]>> {
        return withRetry('productRepository.findSupplierLinks', async () => {
            const [supplierRows, supplierCosts] = await Promise.all([
                fetchAllPages<ProductSupplier>((from, to) =>
                    supabase
                        .from("product_suppliers")
                        .select(SUPPLIER_READ_COLUMNS)
                        .eq("tenant_id", tenantId)
                        .order("is_primary", { ascending: false })
                        .order("created_at", { ascending: true })
                        .order("id")
                        .range(from, to),
                ),
                fetchAllPages<{ id: string; unit_cost: number | null }>((from, to) =>
                    supabase.rpc("supplier_unit_costs", { p_tenant_id: tenantId }).order("id").range(from, to),
                ),
            ]);
            const unitCostBySupplier = new Map(supplierCosts.map((row) => [row.id, row.unit_cost]));
            const suppliersByProduct = new Map<string, ProductSupplier[]>();
            for (const row of supplierRows) {
                if (!row.product_id) continue;
                const withCost = { ...row, unit_cost: row.id ? unitCostBySupplier.get(row.id) ?? null : null };
                const list = suppliersByProduct.get(row.product_id);
                if (list) list.push(withCost);
                else suppliersByProduct.set(row.product_id, [withCost]);
            }
            return suppliersByProduct;
        });
    },

    /**
     * After an order: `products` that had no supplier are bought from this one
     * from now on, and its products without a number get the number.
     */
    async rememberSupplier(tenantId: string, supplier: { name: string; phone: string | null; leadDays: number }, products: readonly string[]): Promise<void> {
        if (products.length > 0) {
            const { error } = await supabase.from("product_suppliers").insert(
                products.map((product_id) => ({
                    product_id,
                    tenant_id: tenantId,
                    supplier_name: supplier.name,
                    supplier_contact: supplier.phone,
                    lead_time_days: supplier.leadDays,
                    is_primary: true,
                })),
            );
            if (error) throw error;
        }
        if (supplier.phone) {
            const { error } = await supabase
                .from("product_suppliers")
                .update({ supplier_contact: supplier.phone })
                .eq("tenant_id", tenantId)
                .eq("supplier_name", supplier.name)
                .is("supplier_contact", null);
            if (error) throw error;
        }
    },

    /**
     * Cost of these products of `tenantId`, for those this member may see cost
     * of (all for admins, supplies for other editors). Missing = hidden.
     */
    async getProductCosts(tenantId: string, ids: string[]): Promise<Map<string, number | null>> {
        const out = new Map<string, number | null>();
        for (const [id, c] of costMaps(await fetchCostRowsFor(tenantId, ids)).productCost) out.set(id, c.cost);
        return out;
    },

    /**
     * Products of `tenantId` whose name contains `term`, for the top-bar search.
     * Only the columns a result row and its preview show, and at most `limit` of them, so a
     * keystroke never pulls the whole catalogue with its variants.
     *
     * `*` and `%` are LIKE wildcards (PostgREST's and Postgres's) and `\` escapes
     * the next character; none means anything in a product name, so they are
     * dropped rather than escaped. An empty remainder searches nothing.
     */
    async searchByName(tenantId: string, term: string, limit: number): Promise<ProductSearchMatch[]> {
        // Dropped: LIKE wildcards, and the quote / backslash that would end or
        // escape the double-quoted values below. Quoting keeps ',', '.', ':'
        // and parentheses in a term from breaking the `or` filter apart.
        const text = term.replace(/[*%"\\]/g, "").trim();
        if (!text) return [];
        // A product is searched by every name it goes by, not only the
        // catalogue name: order cards show the short name or the name the
        // order arrived with (e.g. "بيرسيفيرون" for "عطر برسيفيرون الفاخر…"),
        // and that is what a merchant types. The aliases are the names
        // imported orders used; an alias matches when typed in full.
        const like = `"*${text}*"`;
        const { data, error } = await supabase
            .from("products")
            .select("id, name, price, image_url, stock_quantity, reserved_quantity, is_visible, is_archived, is_supply, sell_unit")
            .eq("tenant_id", tenantId)
            .or(
                `name.ilike.${like},display_name.ilike.${like},short_name.ilike.${like},sku.ilike.${like},` +
                `lightfunnels_aliases.cs.{"${text}"}`,
            )
            .order("name", { ascending: true })
            .limit(limit);
        if (error) throw error;
        return (data ?? []) as ProductSearchMatch[];
    },

    /**
     * Recompute reserved_quantity for all products in the tenant from active
     * (RESERVED-phase) orders. Run after manual data fixes to re-sync.
     */
    async recomputeInventory(tenantId: string | null): Promise<void> {
        return withRetry('productRepository.recomputeInventory', async () => {
            const { error } = await supabase.rpc('recompute_inventory', { p_tenant_id: tenantId });
            if (error) throw error;
        });
    },

    /**
     * Add (positive) or remove (negative) units of a product or variant. The
     * database applies the delta to the current stock and logs who and why.
     * Returns the new stock. Not retried: a retry after a lost response would
     * apply the delta twice.
     */
    async adjustStock(args: { productId: string; variantId?: string | null; delta: number; reason: string; notes?: string }): Promise<number> {
        const { data, error } = await supabase.rpc("adjust_product_stock", {
            p_product_id: args.productId,
            p_variant_id: args.variantId ?? undefined,
            p_delta: args.delta,
            p_reason: args.reason,
            p_notes: args.notes,
        });
        if (error) throw error;
        return data;
    },

    /**
     * Set stock to what was counted on the shelf. The difference from the
     * current stock is logged as a count. Returns the new stock.
     */
    async setCountedStock(args: { productId: string; variantId?: string | null; counted: number; notes?: string }): Promise<number> {
        const { data, error } = await supabase.rpc("set_counted_stock", {
            p_product_id: args.productId,
            p_variant_id: args.variantId ?? undefined,
            p_counted: args.counted,
            p_notes: args.notes,
        });
        if (error) throw error;
        return data;
    },

    /**
     * Set the open-box pile from a shelf count. The database subtracts the
     * open-box units confirmed orders still hold and logs the difference.
     * Returns the open box left to sell.
     */
    async setCountedOpenBox(args: { productId: string; variantId?: string | null; counted: number; notes?: string }): Promise<number> {
        const { data, error } = await supabase.rpc("set_counted_open_box", {
            p_product_id: args.productId,
            p_variant_id: args.variantId ?? undefined,
            p_counted: args.counted,
            p_notes: args.notes,
        });
        if (error) throw error;
        return data;
    },

    /** Insert a new product. Returns the created product. */
    async create(productData: NewProduct, tenantId: string | null): Promise<Product> {
        // Strip computed/joined fields that have no column on `products`.
        // NOTE: `sku` is a real, writable column (used by LightFunnels order
        // matching) — it must stay in the payload, not be stripped here.
        const { variants: _variants, times_sold: _ts, total_revenue: _tr, times_sold_30d: _ts30, revenue_30d: _r30, profit_margin: _pm, average_order_value: _aov, ...data } = productData as Record<string, unknown>;
        return insertOnce<Product>("products", { ...data, is_archived: false, tenant_id: tenantId }, PRODUCT_READ_COLUMNS);
    },

    /**
     * Update a product by ID and return its new updated_at. With
     * `expectedUpdatedAt`, the write applies only if the row still carries
     * that value (updated_at moves on every detail change, not on stock
     * movements); otherwise ProductChangedElsewhereError.
     */
    async update(id: string, data: ProductUpdate, opts: { expectedUpdatedAt?: string } = {}): Promise<string | null> {
        return withRetry('productRepository.update', async () => {
            // Strip computed/joined fields and immutable keys. `sku` is a real,
            // writable column (LightFunnels order matching depends on it) — keep it.
            assertNoStock("productRepository.update", data);
            const { variants: _variants, times_sold: _ts, total_revenue: _tr, times_sold_30d: _ts30, revenue_30d: _r30, profit_margin: _pm, average_order_value: _aov, id: _id, created_at: _ca, ...updateData } = data as Record<string, unknown>;
            let query = supabase.from("products").update(updateData).eq("id", id);
            if (opts.expectedUpdatedAt) query = query.eq("updated_at", opts.expectedUpdatedAt);
            const { data: changed, error } = await query.select("id, updated_at");

            if (error) throw error;
            if ((changed?.length ?? 0) === 0 && opts.expectedUpdatedAt) {
                // Zero rows is either "someone saved first" or "not allowed":
                // a still-readable row with a different updated_at is the first.
                const { data: current } = await supabase.from("products").select("updated_at").eq("id", id).maybeSingle();
                if (current && current.updated_at !== opts.expectedUpdatedAt) throw new ProductChangedElsewhereError();
            }
            assertChanged("productRepository.update", changed, 1);
            return (changed?.[0] as { updated_at: string | null } | undefined)?.updated_at ?? null;
        }, WRITE_ONCE);
    },

    /**
     * Throw ProductChangedElsewhereError when the product no longer carries
     * `expectedUpdatedAt`: the editor checks this before deleting variants,
     * which cannot be undone if the save then loses to someone else's.
     */
    async assertUnchanged(id: string, expectedUpdatedAt: string): Promise<void> {
        const { data, error } = await supabase.from("products").select("updated_at").eq("id", id).maybeSingle();
        if (error) throw error;
        if (data && data.updated_at !== expectedUpdatedAt) throw new ProductChangedElsewhereError();
    },

    /**
     * Swap a gallery photo with the main one in one database step
     * (swap_product_main_photo), so the same photo never ends up both main and
     * in the strip. Refused with ProductChangedElsewhereError when the main
     * photo or the product moved on since `expectedUpdatedAt`.
     */
    async swapMainPhoto(args: { productId: string; imageId: string; mainUrl: string; expectedUpdatedAt: string | null }): Promise<{ image_url: string; updated_at: string }> {
        const { data, error } = await supabase.rpc("swap_product_main_photo", {
            p_product: args.productId,
            p_image: args.imageId,
            p_main: args.mainUrl,
            p_expected_updated_at: args.expectedUpdatedAt,
        });
        if (error?.code === "PT409") throw new ProductChangedElsewhereError();
        if (error) throw error;
        return data as { image_url: string; updated_at: string };
    },

    /** Archive a product. */
    async archive(id: string): Promise<void> {
        return withRetry('productRepository.archive', async () => {
            const { data: changed, error } = await supabase
                .from("products")
                .update({ is_archived: true })
                .eq("id", id)
                .select("id");

            if (error) throw error;
            assertChanged("productRepository.archive", changed, 1);
        });
    },

    /** Restore an archived product. */
    async restore(id: string): Promise<void> {
        return withRetry('productRepository.restore', async () => {
            const { data: changed, error } = await supabase
                .from("products")
                .update({ is_archived: false })
                .eq("id", id)
                .select("id");

            if (error) throw error;
            assertChanged("productRepository.restore", changed, 1);
        });
    },

    /** Hard-delete a product. */
    async delete(id: string): Promise<void> {
        return withRetry('productRepository.delete', async () => {
            const { data: changed, error } = await supabase
                .from("products")
                .delete()
                .eq("id", id)
                .select("id");

            if (error) throw error;
            assertChanged("productRepository.delete", changed, 1);
        }, WRITE_ONCE);
    },

    /** One product's price. Refused when it is no longer `from`. */
    async changePrice({ id, from, price, clearCompareAt, withSizes }: { id: string; from: number; price: number; clearCompareAt: boolean; withSizes: boolean }): Promise<void> {
        await setProductPrices("productRepository.changePrice", "Manual price update", [
            { id, price, expected_price: from, set_compare_at: clearCompareAt, compare_at_price: null, with_sizes: withSizes },
        ]);
    },

    /**
     * Bulk price change with its side effects, in one database transaction: a
     * compare-at ("was") price that is no longer above the new price is
     * cleared, and each changed price lands in the price history. Either
     * everything applies or nothing does.
     */
    async bulkChangePrice(
        changes: { id: string; clearCompareAt: boolean; clearWebsitePrice: boolean; withSizes: boolean }[],
        price: number,
    ): Promise<void> {
        await setProductPrices("productRepository.bulkChangePrice", "Bulk price change", changes.map((c) => ({
            id: c.id,
            price,
            set_compare_at: c.clearCompareAt,
            compare_at_price: null,
            // Cleared = the website charges the new price too.
            set_website: c.clearWebsitePrice,
            website_price: null,
            with_sizes: c.withSizes,
        })));
    },

    /**
     * Undo of a price change: each product gets its own previous price back,
     * and its "was" / website price only where the change cleared them, so an
     * edit made to those since is not overwritten. Refused when someone edited
     * a price since.
     */
    async restorePrices(
        previous: { id: string; price: number; compare_at_price: number | null; website_price: number | null; currentPrice: number; restoreCompareAt: boolean; restoreWebsite: boolean; withSizes: boolean }[],
    ): Promise<void> {
        await setProductPrices("productRepository.restorePrices", "Bulk price change undone", previous.map((p) => ({
            id: p.id,
            price: p.price,
            expected_price: p.currentPrice,
            set_compare_at: p.restoreCompareAt,
            compare_at_price: p.compare_at_price,
            set_website: p.restoreWebsite,
            website_price: p.website_price,
            with_sizes: p.withSizes,
        })));
    },

    /** Products whose cost rose while the price stayed (products.manage). */
    async getCostRises(tenantId: string): Promise<CostRise[]> {
        return withRetry('productRepository.getCostRises', async () => {
            const { data, error } = await supabase.rpc("cost_rises", { p_tenant_id: tenantId });
            if (error) throw error;
            return data;
        });
    },

    /** New prices after a cost rise, each product its own, all in one transaction. */
    async raisePrices(raises: readonly PriceRaise[]): Promise<void> {
        await setProductPrices("productRepository.raisePrices", "Cost went up", raises.map((r) => ({
            id: r.id,
            price: r.price,
            expected_price: r.expectedPrice,
            set_compare_at: r.clearCompareAt,
            compare_at_price: null,
            set_website: r.websitePrice !== null,
            website_price: r.websitePrice,
            with_sizes: r.withSizes,
        })));
    },

    /** «خليها مثل ما هي»: the merchant saw the rise and keeps the price. */
    async keepPricesAfterCostRise(tenantId: string, ids: string[]): Promise<void> {
        return withRetry('productRepository.keepPricesAfterCostRise', async () => {
            const { error } = await supabase.rpc("keep_prices_after_cost_rise", { p_tenant_id: tenantId, p_product_ids: ids });
            if (error?.code === INSUFFICIENT_PRIVILEGE) throw new ProductWriteDeniedError("productRepository.keepPricesAfterCostRise");
            if (error) throw error;
        }, WRITE_ONCE);
    },

    /** The products sheet: each cell with the value it replaces. All of them or none. */
    async saveSheet(tenantId: string, rows: readonly SheetRow[], reason: string): Promise<void> {
        return withRetry('productRepository.saveSheet', async () => {
            const { error } = await supabase.rpc("save_product_sheet", {
                p_tenant_id: tenantId,
                p_rows: rows.map(({ id, was, now }) => ({ id, was: { ...was }, now: { ...now } })),
                p_reason: reason,
            });
            if (error?.code === INSUFFICIENT_PRIVILEGE) throw new ProductWriteDeniedError("productRepository.saveSheet");
            if (error) throw error;
        }, WRITE_ONCE);
    },

    /** Bulk-archive multiple products. All or nothing: one statement for the whole selection. */
    async bulkArchive(ids: string[]): Promise<void> {
        return withRetry('productRepository.bulkArchive', async () => {
            await setProductFields("productRepository.bulkArchive", ids, { is_archived: true });
        });
    },

    /** Bulk-restore multiple archived products. All or nothing: one statement for the whole selection. */
    async bulkRestore(ids: string[]): Promise<void> {
        return withRetry('productRepository.bulkRestore', async () => {
            await setProductFields("productRepository.bulkRestore", ids, { is_archived: false });
        });
    },

    /** Bulk-delete multiple products permanently. All or nothing. */
    async bulkDelete(ids: string[]): Promise<void> {
        return withRetry('productRepository.bulkDelete', async () => {
            const { error } = await supabase.rpc("bulk_delete_products", { p_ids: ids });
            if (error?.code === INSUFFICIENT_PRIVILEGE) throw new ProductWriteDeniedError("productRepository.bulkDelete");
            if (error) throw error;
        }, WRITE_ONCE);
    },

    /** Bulk-update storefront visibility for multiple products. All or nothing: one statement for the whole selection. */
    async bulkUpdateVisibility(ids: string[], isVisible: boolean): Promise<void> {
        return withRetry('productRepository.bulkUpdateVisibility', async () => {
            await setProductFields("productRepository.bulkUpdateVisibility", ids, { is_visible: isVisible });
        });
    },

    /** Bulk-update category for multiple products. Pass null to clear category. All or nothing: one statement for the whole selection. */
    async bulkUpdateCategory(ids: string[], categoryId: string | null): Promise<void> {
        return withRetry('productRepository.bulkUpdateCategory', async () => {
            await setProductFields("productRepository.bulkUpdateCategory", ids, { category_id: categoryId });
        });
    },

    /** Set the same fields on every selected product (or supply). All or nothing. */
    async bulkUpdateFields(ids: string[], fields: BulkProductFields): Promise<void> {
        return withRetry('productRepository.bulkUpdateFields', async () => {
            await setProductFields("productRepository.bulkUpdateFields", ids, fields);
        });
    },

    /** Bulk-update display_order for multiple products. */
    async bulkUpdateDisplayOrder(updates: { id: string; display_order: number }[]): Promise<void> {
        return withRetry('productRepository.bulkUpdateDisplayOrder', async () => {
            // One statement: a failure leaves the list as it was, never half-reordered.
            const { error } = await supabase.rpc("set_product_display_order", { p_orders: updates });
            if (error?.code === INSUFFICIENT_PRIVILEGE) throw new ProductWriteDeniedError("productRepository.bulkUpdateDisplayOrder");
            if (error) throw error;
        }, WRITE_ONCE);
    },

    /** Fetch price history for a product. */
    async getPriceHistory(productId: string): Promise<ProductPriceHistory[]> {
        return withRetry('productRepository.getPriceHistory', async () => {
            const { data, error } = await supabase
                .from("product_price_history")
                .select("*")
                .eq("product_id", productId)
                // The product's own price; variant prices have their own rows.
                .is("variant_id", null)
                .order("created_at", { ascending: false })
                // The editor shows the recent trail; a hot product has tens of thousands of rows.
                .limit(HISTORY_LIMIT);

            if (error) throw error;
            return data || [];
        });
    },

    // =============================================
    // «آخر سعر»: the lowest price staff may give
    // =============================================

    /** Every product with a lowest price, by product id. */
    async getFloorPrices(tenantId: string): Promise<Map<string, number>> {
        return withRetry('productRepository.getFloorPrices', async () => {
            const { data, error } = await supabase
                .from("product_floor_prices")
                .select("product_id, price")
                .eq("tenant_id", tenantId);
            if (error) throw error;
            return new Map(data.map((row): [string, number] => [row.product_id, row.price]));
        });
    },

    /** One product's lowest price, or null when none is set. */
    async getFloorPrice(productId: string): Promise<number | null> {
        return withRetry('productRepository.getFloorPrice', async () => {
            const { data, error } = await supabase
                .from("product_floor_prices")
                .select("price")
                .eq("product_id", productId)
                .maybeSingle();
            if (error) throw error;
            return data?.price ?? null;
        });
    },

    /** Sets the lowest price, or takes it away with null. */
    async setFloorPrice(tenantId: string, productId: string, price: number | null): Promise<void> {
        return withRetry('productRepository.setFloorPrice', async () => {
            const { error } = price === null
                ? await supabase.from("product_floor_prices").delete().eq("tenant_id", tenantId).eq("product_id", productId)
                : await supabase.from("product_floor_prices").upsert({ tenant_id: tenantId, product_id: productId, price });
            if (error?.code === INSUFFICIENT_PRIVILEGE) throw new ProductWriteDeniedError("productRepository.setFloorPrice");
            if (error) throw error;
        }, WRITE_ONCE);
    },

    // =============================================
    // VARIANT OPERATIONS
    // =============================================

    /** Add a variant to a product. */
    async addVariant(productId: string, data: Partial<ProductVariant>, tenantId: string | null): Promise<ProductVariant> {
        return insertOnce<ProductVariant>("product_variants", { product_id: productId, ...data, tenant_id: tenantId }, VARIANT_READ_COLUMNS);
    },

    /** Update a variant. */
    async updateVariant(id: string, data: VariantUpdate): Promise<void> {
        return withRetry('productRepository.updateVariant', async () => {
            assertNoStock("productRepository.updateVariant", data);
            const { data: changed, error } = await supabase
                .from("product_variants")
                .update(data)
                .eq("id", id)
                .select("id");

            if (error) throw error;
            assertChanged("productRepository.updateVariant", changed, 1);
        });
    },

    /** Delete a variant. */
    async deleteVariant(id: string): Promise<void> {
        return withRetry('productRepository.deleteVariant', async () => {
            const { data: changed, error } = await supabase
                .from("product_variants")
                .delete()
                .eq("id", id)
                .select("id");

            if (error) throw error;
            assertChanged("productRepository.deleteVariant", changed, 1);
        });
    },

    // =============================================
    // PRODUCT OPTIONS
    // =============================================

    /**
     * Replace a product's options, price tiers, order bumps, related products,
     * suppliers and bundle items in one transaction (save_product_children):
     * either every table given is replaced or none is.
     */
    async saveChildren(productId: string, children: ProductChildren): Promise<void> {
        const { error } = await supabase.rpc("save_product_children", {
            p_product_id: productId,
            p_children: children as unknown as Json,
        });
        if (error) throw error;
    },

    /** Fetch all options for a product, ordered by display_order. */
    async getProductOptions(productId: string) {
        return withRetry('productRepository.getProductOptions', async () => {
            const { data, error } = await supabase
                .from("product_options")
                .select("*")
                .eq("product_id", productId)
                .order("display_order", { ascending: true });

            if (error) throw error;
            return data || [];
        });
    },


    // =============================================
    // TIERED PRICING
    // =============================================

    /** Fetch tiered pricing for a product, ordered by min_quantity. */
    async getTieredPrices(productId: string) {
        return withRetry('productRepository.getTieredPrices', async () => {
            const { data, error } = await supabase
                .from("product_tiered_pricing")
                .select("*")
                .eq("product_id", productId)
                .order("min_quantity", { ascending: true });

            if (error) throw error;
            return data || [];
        });
    },


    // =============================================
    // ORDER BUMPS
    // =============================================

    /** Fetch order bumps for a product, ordered by display_order. */
    async getOrderBumps(productId: string) {
        return withRetry('productRepository.getOrderBumps', async () => {
            const { data, error } = await supabase
                .from("product_order_bumps")
                .select("*")
                .eq("product_id", productId)
                .order("display_order", { ascending: true });

            if (error) throw error;
            return data || [];
        });
    },


    // =============================================
    // INVENTORY HISTORY (immutable log — insert only)
    // =============================================

    /** Fetch inventory history for a product, newest first. */
    async getInventoryHistory(productId: string) {
        return withRetry('productRepository.getInventoryHistory', async () => {
            const { data, error } = await supabase
                .from("inventory_history")
                .select("*")
                .eq("product_id", productId)
                .order("created_at", { ascending: false })
                .limit(HISTORY_LIMIT);

            if (error) throw error;
            return data || [];
        });
    },


    // =============================================
    // SUPPLIERS
    // =============================================

    /** Fetch suppliers for a product, primary first then by created_at. */
    async getSuppliers(productId: string) {
        return withRetry('productRepository.getSuppliers', async () => {
            const [{ data, error }, { data: costs, error: costError }] = await Promise.all([
                supabase
                    .from("product_suppliers")
                    .select(SUPPLIER_READ_COLUMNS)
                    .eq("product_id", productId)
                    .order("is_primary", { ascending: false })
                    .order("created_at", { ascending: true }),
                // Unit cost only for members who may see cost.
                supabase.rpc("product_supplier_costs", { p_product_id: productId }),
            ]);

            if (error) throw error;
            if (costError) throw costError;
            const unitCost = new Map<string, number | null>((costs ?? []).map((row: { id: string; unit_cost: number | null }) => [row.id, row.unit_cost]));
            return (data ?? []).map((supplier) => ({ ...supplier, unit_cost: unitCost.get(supplier.id) ?? null }));
        });
    },


    // =============================================
    // ACTIVITY LOG (written by the database; read only here)
    // =============================================

    /** Fetch recent activity log entries for a product (max 50). */
    async getActivityLog(productId: string) {
        return withRetry('productRepository.getActivityLog', async () => {
            const { data, error } = await supabase
                .from("product_activity_log")
                .select("*")
                .eq("product_id", productId)
                .order("created_at", { ascending: false })
                .limit(50);

            if (error) throw error;
            return data || [];
        });
    },


    // =============================================
    // BUNDLE ITEMS
    // =============================================

    /** Fetch bundle items for a product, ordered by display_order. */
    async getBundleItems(productId: string) {
        return withRetry('productRepository.getBundleItems', async () => {
            const { data, error } = await supabase
                .from("product_bundle_items")
                .select("*")
                .eq("product_id", productId)
                .order("display_order", { ascending: true });

            if (error) throw error;
            return data || [];
        });
    },

};
