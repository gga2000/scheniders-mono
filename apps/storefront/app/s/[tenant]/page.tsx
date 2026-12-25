import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { isBuilderConfig } from "@scheniders/shared";
import { getTenantBySlug, getTenantByCustomDomain } from "@/lib/tenant";
import { liveStoreExamples } from "@/lib/example-products";
import {
  getProductBySlug,
  getProductImages,
  getProductVariants,
  listProducts,
  listCategories,
  listCategoryProductIds,
  getTenantPublicStats,
  getMaxDiscountPercent,
} from "@/lib/queries";
import { optionalPart } from "@/lib/catalog-lookup";
import { getTemplate } from "@/templates/registry";
import type { TemplateName } from "@/lib/types";
import { buildRuntimeContext, pageSeo, pickV2Page } from "@/lib/storefront-runtime";
import { V2Page } from "@/components/v2-page";
import { V2ProductPage } from "@/components/v2-product-page";
import type { Tenant } from "@/lib/types";
import { pageNeedsFullCatalogue, pageNeedsProductAttributes } from "@scheniders/sections";
import { JsonLd } from "@/components/json-ld";
import {
  buildGridItemList,
  buildFaqSchema,
} from "@/lib/page-structured-data";
import {
  getStorefrontBase,
  organizationJsonLd,
  websiteJsonLd,
  storeDisplayName,
  storeOgImage,
  storeSocialProfiles,
} from "@/lib/seo";
import { shareCard, storeDescription, storeTitle } from "@/lib/share-card";
import { storeSharePicture } from "@/lib/share-picture";

/** Products the home page loads; sections show a slice of the store. */
const HOME_PRODUCT_LIMIT = 24;
/** A menu home (menu_list, box_builder) lays out everything the store
 *  sells; a food seller's whole menu fits well under this. */
const MENU_PRODUCT_LIMIT = 150;

const TEMPLATE_NAMES = new Set<TemplateName>([
  "schneiders",
  "fashion",
  "beauty",
  "electronics",
  "general",
  "clean",
]);

export async function generateMetadata({
  params,
}: {
  params: Promise<{ tenant: string }>;
}): Promise<Metadata> {
  const { tenant: tenantParam } = await params;
  const tenant = tenantParam.startsWith("__domain__")
    ? await getTenantByCustomDomain(tenantParam.replace("__domain__", ""))
    : await getTenantBySlug(tenantParam);
  const v2 = tenant?.store_config_v2 ?? null;
  const own = pageSeo(v2, "home", v2?.default_locale ?? "ar");
  const { baseUrl } = await getStorefrontBase(tenantParam);
  return {
    // Absent fields inherit the layout's title and description.
    ...(own.title ? { title: own.title } : {}),
    ...(own.description ? { description: own.description } : {}),
    ...(own.noindex ? { robots: { index: false, follow: false } } : {}),
    ...(baseUrl ? { alternates: { canonical: baseUrl } } : {}),
    ...(tenant
      ? shareCard({
          tenant,
          title: own.title ?? storeTitle(tenant),
          description: own.description ?? storeDescription(tenant),
          url: baseUrl || undefined,
          picture: storeSharePicture(baseUrl, own.picture || storeOgImage(tenant)),
        })
      : {}),
  };
}

/**
 * The product page of a one-product store (`commerce.single_product_id`),
 * served at the home address. Null — the normal home renders — when the
 * setting is absent, the store has no product page stack, or the product is
 * no longer visible (hidden, archived, deleted): a stale id must never turn
 * the home page into a 404.
 */
async function singleProductHome(tenantParam: string, tenant: Tenant) {
  const v2 = tenant.store_config_v2 ?? null;
  const productId = v2?.commerce?.single_product_id;
  const page = pickV2Page(v2, "product");
  if (!v2 || !productId || !page) return null;
  const product = await getProductBySlug(tenant.id, productId);
  if (!product) return null;
  const [images, variants, categories] = await Promise.all([
    getProductImages(tenant.id, product.id),
    getProductVariants(tenant.id, product.id),
    listCategories(tenant.id),
  ]);
  return (
    <V2ProductPage
      tenantParam={tenantParam}
      tenant={tenant}
      product={product}
      v2={v2}
      page={page}
      images={images.length > 0 ? images : product.image_url ? [product.image_url] : []}
      variants={variants}
      categories={categories}
    />
  );
}

export default async function StorefrontHome({
  params,
  searchParams,
}: {
  params: Promise<{ tenant: string }>;
  searchParams: Promise<{ preview_template?: string }>;
}) {
  const { tenant: tenantParam } = await params;
  const { preview_template } = await searchParams;

  const tenant = tenantParam.startsWith("__domain__")
    ? await getTenantByCustomDomain(tenantParam.replace("__domain__", ""))
    : await getTenantBySlug(tenantParam);

  if (!tenant) notFound();

  // A one-product store opens straight on its offer. An admin legacy
  // preview still gets the legacy template.
  if (!preview_template) {
    const single = await singleProductHome(tenantParam, tenant);
    if (single) return single;
  }

  // Attributes are an extra query, so ask for them only when a home
  // section reads them (the product finder renders nothing without).
  const homeSections = pickV2Page(tenant.store_config_v2, "home")?.sections;
  const withAttributes = pageNeedsProductAttributes(homeSections);
  const productLimit = pageNeedsFullCatalogue(homeSections) ? MENU_PRODUCT_LIMIT : HOME_PRODUCT_LIMIT;
  // One past the cap tells whether the home holds the whole catalogue: a
  // live search over a capped list then hands over to the results page.
  const [loaded, categories, categoryProductIds, publicStats, maxDiscountPct] =
    await Promise.all([
      listProducts(tenant.id, { limit: productLimit + 1, withAttributes }),
      listCategories(tenant.id),
      listCategoryProductIds(tenant.id),
      getTenantPublicStats(tenant.id),
      getMaxDiscountPercent(tenant.id),
    ]);
  const ownProducts = loaded.slice(0, productLimit);
  const productsPartial = loaded.length > productLimit;
  // A new store is filled with marked examples until it has a few products.
  const products = [...ownProducts, ...(await optionalPart(liveStoreExamples(tenant), []))];

  // Allow ?preview_template=<name> to temporarily override the saved template
  // (used by the admin template picker's live preview iframe).
  const preview =
    preview_template && TEMPLATE_NAMES.has(preview_template as TemplateName)
      ? (preview_template as TemplateName)
      : undefined;

  // Prefer the published v2 section model unless the admin is previewing a legacy template.
  const v2 = tenant.store_config_v2 ?? null;

  // EC11: once a tenant has a store builder config we ALWAYS render the v2
  // storefront — even when the home page is empty (0 sections) — so we never
  // silently fall back to the legacy template, which produced a split-brain
  // store (legacy home design + v2 PDP/cart). An empty home renders the v2
  // chrome (header/footer) with an empty body, signalling "add your home
  // sections", not a stale foreign design. The legacy template is reserved for
  // genuinely un-ported tenants and for an explicit admin legacy preview. A
  // config whose pages are not a list is none (isBuilderConfig, EC7), as on
  // every other route, so home never wears the v2 chrome while the product,
  // policy and cart pages show the legacy ones.
  if (!preview && isBuilderConfig(v2)) {
    const homePage =
      pickV2Page(v2, "home") ?? { page_id: "home" as const, sections: [] };
    const runtime = buildRuntimeContext({
      pageId: "home",
      locale: v2.default_locale ?? "ar",
      now: new Date(),
    });
    const { baseUrl, origin } = await getStorefrontBase(tenantParam);
    const orgUrl = baseUrl || origin || "/";
    // The brand kit first: it is what the header shows (the layout's order).
    const logo =
      v2.brand_kit?.identity?.logo_url ||
      tenant.store_config?.logo_url ||
      tenant.branding?.logo_url ||
      null;
    const renderCtx = {
      tenant,
      products,
      products_partial: productsPartial,
      categories,
      category_product_ids: categoryProductIds,
      max_discount_percent: maxDiscountPct ?? undefined,
      public_stats: publicStats ?? undefined,
    };
    // Structured data is derived from the sections the page ACTUALLY
    // renders — the grid's own `selectProducts`, the FAQ's own items — so
    // the markup can never describe a different set than the one on
    // screen. Anything unresolvable yields null and is dropped.
    const structuredData = [
      organizationJsonLd({
        name: storeDisplayName(tenant),
        url: orgUrl,
        logo,
        phone: tenant.contact_phone ?? null,
        profiles: storeSocialProfiles(v2),
      }),
      websiteJsonLd({ name: storeDisplayName(tenant), url: orgUrl }),
      // Examples are not the store's products: never in its structured data.
      buildGridItemList(homePage, { ...renderCtx, products: ownProducts }, runtime, orgUrl),
      buildFaqSchema(homePage, runtime, tenant),
    ].filter((d): d is NonNullable<typeof d> => d !== null);

    return (
      <>
        <JsonLd data={structuredData} />
        <V2Page
          v2={v2}
          page={homePage}
          runtime={runtime}
          renderCtx={renderCtx}
        />
      </>
    );
  }

  // Legacy fallback: stores without a builder config, or an explicit legacy preview.
  const Template = getTemplate(preview ?? tenant.store_config?.template);
  return <Template tenant={tenant} products={products} categories={categories} />;
}
