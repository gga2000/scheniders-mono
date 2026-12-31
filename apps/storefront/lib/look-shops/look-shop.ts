// =====================================================================
// The preview shops: a full example shop per store look
// =====================================================================
// A merchant choosing a look can walk around in it at preview-<look>.<root>:
// the store's real pages, over a shop that is made of code only. Its pages
// come from the look and its goods from the example products
// (shops/<look>.json, written by the merchant app's lib/look-shops); nothing
// of it is in the database. So every loader that a store page calls answers
// for a preview shop from here (lib/queries), before any database is asked,
// and the proxy sends its calls to /api/look-shop, which keeps nothing.
// =====================================================================

import { createHash } from "node:crypto";
import {
  EXAMPLE_PRODUCT_KINDS,
  exampleProductsFor,
  lookExamplesFor,
  type I18nString,
  type LookExample,
  type ProductReview,
} from "@scheniders/shared";
import { lookShopSlug, type LookShopFile, type LookShopGood } from "@scheniders/shared/look-shop";
import { exampleProduct, exampleReviews } from "@/lib/example-product";
import type { CartItem, Category, Product, ProductVariant, Tenant } from "@/lib/types";
import lookNames from "./shops/index.json";

export interface LookShop {
  lookId: string;
  lookName: I18nString;
  /** Drawn for one shop: nobody is offered this look. */
  ownShop: boolean;
  tenant: Tenant;
  /** In the shop's own order, like the catalogue's. */
  products: Product[];
  variants: ReadonlyMap<string, ProductVariant[]>;
  /** What buyers wrote, by product, for the looks whose examples bring their reviews. */
  reviews: ReadonlyMap<string, ProductReview[]>;
  categories: Category[];
  productIdsByCategory: Readonly<Record<string, string[]>>;
}

/** A version-8 UUID made from a name. The database makes version-4 ids, so
 *  nothing of a preview shop can carry the id of something real. */
function steadyId(name: string): string {
  const hex = createHash("sha256").update(`look-shop/${name}`).digest("hex");
  return [hex.slice(0, 8), hex.slice(8, 12), `8${hex.slice(12, 15)}`, `8${hex.slice(15, 18)}`, hex.slice(18, 30)].join("-");
}

/** Every look with its name, by id. */
const LOOK_NAMES: ReadonlyMap<string, I18nString> = new Map(Object.entries(lookNames));
const lookIds = [...LOOK_NAMES.keys()];
const LOOK_BY_SLUG: ReadonlyMap<string, string> = new Map(lookIds.map((id) => [lookShopSlug(id), id]));
const LOOK_BY_TENANT_ID: ReadonlyMap<string, string> = new Map(lookIds.map((id) => [steadyId(id), id]));

/** Built once per server and shared: the shops change only with a deploy. */
const built = new Map<string, Promise<LookShop>>();

function lookShop(lookId: string): Promise<LookShop> {
  let shop = built.get(lookId);
  if (!shop) {
    shop = import(`./shops/${lookId}.json`).then((m: { default: LookShopFile }) => buildLookShop(m.default));
    built.set(lookId, shop);
  }
  return shop;
}

/** The preview shop at this address, or null when it is none. */
export async function lookShopBySlug(slug: string): Promise<LookShop | null> {
  const lookId = LOOK_BY_SLUG.get(slug);
  return lookId ? lookShop(lookId) : null;
}

export function isLookShopId(tenantId: string): boolean {
  return LOOK_BY_TENANT_ID.has(tenantId);
}

/** The preview shop with this tenant id, or null (at once) for a real shop. */
export function lookShopById(tenantId: string): Promise<LookShop> | null {
  const lookId = LOOK_BY_TENANT_ID.get(tenantId);
  return lookId ? lookShop(lookId) : null;
}

/** The look's name as a merchant reads it. */
export function lookNameOf(lookId: string): string {
  return LOOK_NAMES.get(lookId)?.ar ?? lookId;
}

/** What the store reads of a category (lib/queries, readCategories). */
type CategoryRow = Pick<
  Category,
  "id" | "tenant_id" | "name" | "slug" | "description" | "image_url" | "parent_id" | "display_order"
>;

/** Where the merchant app offers this look (its "change your look" page): on
 *  its preview shop, or on the merchant's own shop when that is what they were
 *  walking in. */
export function lookChoiceUrl(lookId: string, shop: "preview" | "mine" = "preview"): string {
  const platform = process.env.NEXT_PUBLIC_PLATFORM_ORIGIN ?? "https://app.usefermi.com";
  return `${platform}/store/looks?look=${encodeURIComponent(lookId)}${shop === "mine" ? "&shop=mine" : ""}`;
}

/** Two goods for a cart nobody has filled yet, in a shop that is only being
 *  looked at. A service is booked, never put in a cart, so a booking shop has
 *  none. */
export function sampleCartOf(products: readonly Product[]): CartItem[] {
  return products
    .filter((p) => p.product_type !== "service" && p.stock_quantity > 0)
    .slice(0, 2)
    .map((p) => {
      const variant = p.variant_summary?.find((v) => v.available > 0);
      const price = variant?.price ?? p.price;
      return {
        product_id: p.id,
        variant_id: variant?.id ?? null,
        name: p.name,
        variant_name: variant?.name ?? null,
        price,
        base_price: price,
        quantity: 1,
        image_url: p.image_url,
      };
    });
}

function exampleOf(good: LookShopGood): LookExample {
  const [set, slug] = good.split("/");
  const own = lookExamplesFor(set);
  const list: LookExample[] = own.length > 0 ? own : EXAMPLE_PRODUCT_KINDS.includes(set) ? exampleProductsFor(set) : [];
  const example = list.find((e) => e.slug === slug);
  if (!example) throw new Error(`Preview shop: no example product ${good}`);
  return example;
}

/** The shop's file says which shelf a good stands on, not the example. */
const OFF_THE_SHELF = { live: false, categories: [] };

export function buildLookShop(file: LookShopFile): LookShop {
  const tenantId = steadyId(file.look_id);
  const productId = (good: LookShopGood) => steadyId(`${file.look_id}/product/${good}`);
  const variants = new Map<string, ProductVariant[]>();
  const reviews = new Map<string, ProductReview[]>();

  const categories = file.categories.map(
    (c, i): CategoryRow => ({
      id: steadyId(`${file.look_id}/category/${c.slug}`),
      tenant_id: tenantId,
      name: c.name_ar,
      slug: c.slug,
      description: null,
      image_url: file.category_photos ? exampleProduct(exampleOf(c.goods[0]), tenantId, "ar", i, OFF_THE_SHELF).image_url : null,
      parent_id: null,
      display_order: i,
    }),
  );

  const goods = [...new Set(file.categories.flatMap((c) => c.goods))];
  const products = goods.map((good, i): Product => {
    const id = productId(good);
    const { variants: rows, ...example } = exampleProduct(exampleOf(good), tenantId, "ar", i, OFF_THE_SHELF);
    const own = (rows ?? []).map(
      (v, n): ProductVariant => ({
        ...v,
        id: steadyId(`${file.look_id}/product/${good}/${n + 1}`),
        product_id: id,
        tenant_id: tenantId,
        price: v.price ?? example.price,
        sku: null,
      }),
    );
    if (own.length > 0) variants.set(id, own);
    const written = exampleReviews(exampleOf(good), id);
    if (written.length > 0) reviews.set(id, written);
    const minutes = file.minutes?.[good];
    return {
      ...example,
      id,
      display_order: i,
      category_id: categories[file.categories.findIndex((c) => c.goods.includes(good))].id,
      ...(own.length > 0
        ? {
            variant_summary: own.map((v) => ({
              id: v.id,
              name: v.name,
              price: v.price,
              option_values: v.option_values ?? null,
              available: v.stock_quantity,
              image_url: v.image_url ?? null,
            })),
          }
        : {}),
      ...(minutes ? { product_type: "service", booking_enabled: true, duration_minutes: minutes } : {}),
    };
  });

  return {
    lookId: file.look_id,
    lookName: file.look_name_i18n,
    ownShop: file.own_shop === true,
    tenant: {
      id: tenantId,
      business_name: file.shop_name,
      slug: lookShopSlug(file.look_id),
      status: "active",
      branding: {},
      store_config: null,
      // One basket for several people is kept by the shop, and this one keeps nothing.
      store_config_v2: { ...file.config, commerce: { ...file.config.commerce, finding: { ...file.config.commerce?.finding, group_basket: false } } },
      // The order form then says that an order here is only a try.
      is_demo: true,
    },
    products,
    variants,
    reviews,
    categories: categories as Category[],
    productIdsByCategory: Object.fromEntries(file.categories.map((c, i) => [categories[i].id, c.goods.map(productId)])),
  };
}
