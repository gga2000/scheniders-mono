// =====================================================================
// /_preview/[tenant]/[page_id]
// =====================================================================
// Editor preview route. Loaded by the platform's store-builder-v2 iframe
// (see `apps/platform/components/store-builder-v2/preview-frame.tsx`).
//
// URL shape:
//   /_preview/{tenant.slug}/{page_id}
//     ?token=dev-preview-token
//     &page={page_id}            (alias of path segment — path wins)
//     &breakpoint=mobile|tablet|desktop
//     &locale=ar|en|ku
//     &governorate=...           (optional)
//     &product_slug=...          (when page_id=product; the slug or the id;
//                                 left out = the store's first product)
//     &category_slug=...         (when page_id=category; empty = all the
//                                 products; left out = the first category
//                                 that holds any)
//     &order=...                 (when page_id=checkout_success)
//     &view=pictures             (home only: the editor's section pictures)
//
// Behavior:
//   1. Validates the preview token (hardcoded `dev-preview-token` for
//      now). Returns 401 page on mismatch.
//      TODO(prod): replace with a short-lived JWT signed with a server
//      secret, scoped to a specific `tenant_id`. Verify via a shared
//      helper from `@scheniders/shared`.
//   2. Resolves the tenant (subdomain slug OR `__domain__<host>` prefix).
//   3. Reads `tenant.store_config_v2_draft ?? tenant.store_config_v2`.
//      Falls back to the legacy template for `page=home` if neither is
//      present (with an inline banner). Other pages show a placeholder.
//   4. Builds a `RuntimeContext` from search params and renders the
//      v2 page via `<RenderPage />`.
//   5. Mounts the click-to-edit bridge unconditionally — the bridge
//      itself no-ops when `window.parent === window` so direct visits
//      still work for smoke testing.
// =====================================================================

import type { Metadata } from "next";
import { notFound } from "next/navigation";
import {
  EMPTY_BRAND_KIT,
  buildBrandKitFontsUrl,
  buildBrandKitVars,
  findingSettings,
  isBuilderConfig,
} from "@scheniders/shared";
import type {
  BrandKit,
  Breakpoint,
  GovernorateCode,
  LocaleCode,
  PageConfig,
  PageId,
  RuntimeContext,
  StoreConfigV2,
} from "@scheniders/shared";
import { canPreviewDraft } from "@/lib/preview-access";
import { isOwnAddress, resolvePreviewTenant } from "@/lib/preview-tenant";
import { adShelfProducts } from "@/lib/finding";
import {
  listProducts,
  listCategories,
  getProductBySlug,
  getCategoryBySlug,
  listCategoryProductIds,
  getTenantPublicStats,
  getMaxDiscountPercent,
  listProductQuestions,
  storeProductCount,
} from "@/lib/queries";
import { optionalPart } from "@/lib/catalog-lookup";
import { loadCategoryProducts, loadPickedProducts, loadProductPage, loadThankYouProducts, menuCovers, withQuotedReviews } from "@/lib/page-data";
import { StoreBaseProvider } from "@/lib/store-context";
import { pickV2Page } from "@/lib/storefront-runtime";
// Import from the barrel (not RenderSection directly) so the section
// registry's side-effect registrations execute on this route.
// (We render via SchneidersPreviewLiveRenderer, which uses RenderSection
// internally and supports postMessage updates from the editor; the
// barrel import below also runs the side-effect registry registrations.)
import { hasDefaultSections, pageNeedsFullCatalogue, toSectionTenant, withOfferPicture } from "@scheniders/sections"; // also registers all built-in sections (barrel side effect)
import { SchneidersPreviewBridge } from "@/components/schneiders-preview-bridge";
import { SchneidersPreviewLiveRenderer } from "@/components/schneiders-preview-live-renderer";
import { PreviewSampleCart } from "@/components/preview-sample-cart";
import { sampleCartLines } from "@/lib/preview-sample-cart-lines";
import { PreviewBrandSurface } from "@/components/preview-brand-surface";
import { PreviewSettingSpot } from "@/components/preview-setting-spot";
import { PreviewSectionPictures } from "@/components/preview-section-pictures";
import { PreviewExamplesBar } from "@/components/preview-examples-bar";
import { exampleMaxDiscount } from "@/lib/example-product";
import { exampleProducts, examplesToShow, placeExamples } from "@/lib/example-products";
import { sampleProducts } from "@/lib/section-picture-samples";
import { getTemplate } from "@/templates/registry";
import type { Product, Category } from "@/lib/types";

/* ─────────────────────────────────────────────────────────────────── */
/* Constants                                                            */
/* ─────────────────────────────────────────────────────────────────── */

const VALID_PAGE_IDS = new Set<PageId>([
  "home",
  "category",
  "product",
  "search",
  "cart",
  "checkout",
  "checkout_success",
  "track",
  "about",
  "faq",
  "contact",
  "policy_shipping",
  "policy_returns",
  "policy_privacy",
  "policy_terms",
  "not_found",
]);

/** Pages the preview shows as a shopper with something in the cart sees
 *  them: the cart and the checkout, and the product page, whose sticky bar's
 *  button to the checkout waits for something in the cart. */
const SAMPLE_CART_PAGES = new Set<PageId>(["product", "cart", "checkout"]);

const VALID_BREAKPOINTS = new Set<Breakpoint>(["mobile", "tablet", "desktop"]);
const VALID_LOCALES = new Set<LocaleCode>(["ar", "en", "ku"]);

/* ─────────────────────────────────────────────────────────────────── */
/* Param helpers                                                        */
/* ─────────────────────────────────────────────────────────────────── */

function asPageId(v: string | undefined, fallback: PageId): PageId {
  return v && VALID_PAGE_IDS.has(v as PageId) ? (v as PageId) : fallback;
}

function asBreakpoint(v: string | undefined): Breakpoint {
  return v && VALID_BREAKPOINTS.has(v as Breakpoint)
    ? (v as Breakpoint)
    : "mobile";
}

function asLocale(v: string | undefined): LocaleCode {
  return v && VALID_LOCALES.has(v as LocaleCode) ? (v as LocaleCode) : "en";
}

function firstParam(
  v: string | string[] | undefined,
): string | undefined {
  if (Array.isArray(v)) return v[0];
  return v;
}

/* ─────────────────────────────────────────────────────────────────── */
/* 401 page                                                             */
/* ─────────────────────────────────────────────────────────────────── */

function UnauthorizedPage() {
  return (
    <main
      style={{
        minHeight: "100vh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: "#f4f4f5",
        fontFamily:
          "ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, sans-serif",
      }}
    >
      <div style={{ textAlign: "center", padding: "1.5rem", maxWidth: 360 }}>
        <h1
          style={{
            margin: 0,
            fontSize: "1.5rem",
            fontWeight: 700,
            color: "#18181b",
          }}
        >
          Unauthorized
        </h1>
        <p
          style={{
            marginTop: "0.5rem",
            color: "#52525b",
            fontSize: "0.875rem",
          }}
        >
          A valid preview token is required to view this page.
        </p>
      </div>
    </main>
  );
}

/* ─────────────────────────────────────────────────────────────────── */
/* Placeholder when no v2 config exists                                 */
/* ─────────────────────────────────────────────────────────────────── */

function NoV2Placeholder({
  pageId,
  reason,
}: {
  pageId: PageId;
  reason: string;
}) {
  return (
    <main
      style={{
        minHeight: "100vh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: "#fafaf9",
        fontFamily:
          "ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, sans-serif",
        padding: "2rem",
      }}
    >
      <div style={{ textAlign: "center", maxWidth: 480 }}>
        <h1
          style={{
            margin: 0,
            fontSize: "1.25rem",
            fontWeight: 700,
            color: "#27272a",
          }}
        >
          No v2 config for “{pageId}”
        </h1>
        <p
          style={{
            marginTop: "0.5rem",
            color: "#71717a",
            fontSize: "0.875rem",
            lineHeight: 1.5,
          }}
        >
          {reason}
        </p>
      </div>
    </main>
  );
}

/* ─────────────────────────────────────────────────────────────────── */
/* Legacy fallback banner                                               */
/* ─────────────────────────────────────────────────────────────────── */

function LegacyFallbackBanner() {
  return (
    <div
      style={{
        background: "#fef3c7",
        color: "#78350f",
        padding: "0.5rem 1rem",
        fontSize: "0.8125rem",
        textAlign: "center",
        fontFamily: "system-ui, sans-serif",
        borderBottom: "1px solid #fde68a",
      }}
    >
      This tenant hasn’t migrated to v2 yet — preview is showing the legacy
      template via fallback.
    </div>
  );
}

/* ─────────────────────────────────────────────────────────────────── */
/* Route                                                                */
/* ─────────────────────────────────────────────────────────────────── */

interface PreviewParams {
  tenant: string;
  page_id: string;
}

interface PreviewSearchParams {
  token?: string | string[];
  page?: string | string[];
  breakpoint?: string | string[];
  locale?: string | string[];
  governorate?: string | string[];
  product_slug?: string | string[];
  category_slug?: string | string[];
  order?: string | string[];
  view?: string | string[];
}

export default async function PreviewPage({
  params,
  searchParams,
}: {
  params: Promise<PreviewParams>;
  searchParams: Promise<PreviewSearchParams>;
}) {
  const { tenant: tenantParam, page_id: pageIdParam } = await params;
  const sp = await searchParams;

  /* ───── Tenant resolution ───── */
  //
  // We resolve the tenant BEFORE the token check so the signed token's
  // `tenant_id` claim can be compared against the resolved tenant.id.
  // Tenant resolution itself doesn't leak data — it only returns a row
  // from the public.tenants table — and matching the token to the URL
  // tenant is what closes the IDOR hole.
  const tenant = await resolvePreviewTenant(tenantParam);
  if (!tenant) notFound();

  /* ───── Token gate ───── */
  //
  // Production path: verify an HMAC-signed token using
  // `PREVIEW_TOKEN_SECRET`. The token's `tenant_id` claim MUST match the
  // resolved tenant — otherwise a token minted for tenant A would let
  // the holder preview tenant B's draft config.
  //
  // Dev fallback: if `PREVIEW_TOKEN_SECRET` is unset AND we're not in
  // production, accept the literal `dev-preview-token` so the local-dev
  // storefront keeps working without the platform running.
  const token = firstParam(sp.token);
  if (!canPreviewDraft(token, tenant.id)) {
    return <UnauthorizedPage />;
  }
  if (!(await isOwnAddress(tenant.id))) notFound();

  /* ───── Param parsing ───── */

  // Path segment is the source of truth; ?page= is supported as an alias
  // so the platform can construct a single URL pattern.
  const queryPage = firstParam(sp.page);
  const pageId: PageId = asPageId(pageIdParam, asPageId(queryPage, "home"));
  const breakpoint: Breakpoint = asBreakpoint(firstParam(sp.breakpoint));
  const locale: LocaleCode = asLocale(firstParam(sp.locale));
  const governorate = firstParam(sp.governorate) as
    | GovernorateCode
    | undefined;
  const productSlug = firstParam(sp.product_slug);
  const categorySlug = firstParam(sp.category_slug);

  /* ───── Config + fallback resolution ───── */

  const v2: StoreConfigV2 | null =
    tenant.store_config_v2_draft ?? tenant.store_config_v2 ?? null;

  /* ───── Page-specific data loading ───── */
  //
  // Every page that can host the product finder loads attributes here,
  // whatever sections it was saved with: the editor pushes section edits
  // over postMessage without a reload, so a finder added after load must
  // still find attributes on the products it was handed.

  let product: Product | undefined;
  let category: Category | undefined;
  let products: Product[] = [];
  const categories: Category[] = await listCategories(tenant.id);
  const [categoryProductIds, publicStats, maxDiscountPct] = await Promise.all([
    listCategoryProductIds(tenant.id),
    getTenantPublicStats(tenant.id),
    getMaxDiscountPercent(tenant.id),
  ]);

  // A store started from a template previews with example products for its
  // kind of shop until it has EXAMPLE_TOP_UP of its own, so the merchant
  // sees what the pages look like filled in (the live store shows them too,
  // marked as examples; see lib/example-products).
  const ownCount = await storeProductCount(tenant.id);
  const examples = examplesToShow(v2, ownCount, tenant.id, locale, { live: false, categories });

  switch (pageId) {
    case "product": {
      // The page a shopper gets for this product, or for the store's first
      // when the editor named none (or one that is no longer for sale).
      const named = productSlug ? await getProductBySlug(tenant.id, productSlug) : null;
      const [first] = named ? [] : await listProducts(tenant.id, { limit: 1 });
      const chosen = named ?? (first ? await getProductBySlug(tenant.id, first.id) : null);
      if (chosen) {
        const shown = await loadProductPage(tenant.id, chosen);
        product = shown.product;
        products = shown.related;
      }
      break;
    }
    case "category": {
      if (categorySlug === undefined) {
        category = categories.find((c) => (categoryProductIds[c.id]?.length ?? 0) > 0 || examples.some((e) => e.category_id === c.id));
      }
      else if (categorySlug) category = (await getCategoryBySlug(tenant.id, categorySlug)) ?? undefined;
      products = category
        ? await loadCategoryProducts(tenant.id, category.id)
        : await listProducts(tenant.id, { limit: 24, withAttributes: true });
      break;
    }
    case "home":
    case "search":
      // A menu home lays out the whole menu, as the live home does; a menu
      // section added after load sees the first 24 until the next reload.
      products = await listProducts(tenant.id, {
        limit: pageId === "home" && pageNeedsFullCatalogue(pickV2Page(v2, "home")?.sections) ? 150 : 24,
        withAttributes: true,
      });
      break;
    case "about":
      // Mirrors the live about route, which loads products only for the finder.
      products = await listProducts(tenant.id, { limit: 48, withAttributes: true });
      break;
    case "checkout_success":
      products = await loadThankYouProducts(tenant.id);
      break;
    default:
      products = [];
      break;
  }

  if (examples.length > 0) {
    if (pageId === "product") {
      if (!product) product = examples.find((p) => p.slug === productSlug) ?? examples[0];
      products = [...products, ...examples.filter((e) => e !== product)];
    } else if (pageId === "home" || pageId === "search" || pageId === "about") {
      products = [...products, ...examples];
    } else if (pageId === "category") {
      // A category's page holds the examples that stand in it, as the live one does.
      const shownId = category?.id;
      products = [...products, ...(shownId ? examples.filter((e) => e.category_id === shownId) : examples)];
    }
  }
  // The buyers a home section quotes, as the live home loads them.
  if (pageId === "home") products = await withQuotedReviews(tenant.id, pickV2Page(v2, "home")?.sections, products);

  // The preview has no shopper cart, so the cart and checkout pages would
  // only ever show their empty state, and a product page's sticky bar would
  // draw its button to the checkout only if the merchant had opened the
  // cart or checkout first (the preview cart keeps its lines). Those pages
  // start an empty preview cart with two real products, so the canvas shows
  // them the same way every time.
  const sampleCart = SAMPLE_CART_PAGES.has(pageId)
    ? sampleCartLines(ownCount === 0 && examples.length > 0 ? examples.slice(0, 2) : await optionalPart(listProducts(tenant.id, { limit: 2 }), []))
    : [];

  /* ───── Runtime context ───── */

  const runtime: RuntimeContext = {
    page_id: pageId,
    breakpoint,
    locale,
    audience_segments: [], // TODO: full segment evaluation
    ab_test_arms: {},
    governorate,
    product_id: product?.id,
    category_id: category?.id,
    now: new Date(),
  };

  /* ───── Brand kit + CSS vars ───── */

  const brandKit: BrandKit = v2?.brand_kit ?? EMPTY_BRAND_KIT;
  // Locale-aware: previewing in ar/ku applies the Arabic font pairing.
  const bkVars = buildBrandKitVars(brandKit, { locale });
  /**
   * Brand vars PLUS the page ground. `bkVars` only declares the custom
   * properties — nothing consumes them for the page background, and
   * globals.css sets a font on `body` but no colour. A dark kit therefore
   * rendered its sections onto the browser's white, so every gap between
   * sections stayed white in the editor canvas and the preview iframe.
   */
  const bkSurface: React.CSSProperties = {
    ...bkVars,
    backgroundColor: "var(--bk-surface, #fff7ed)",
    color: "var(--bk-ink, #1a1a1a)",
    minHeight: "100vh",
  };
  const bkFontsUrl = buildBrandKitFontsUrl(brandKit);
  const bkMotion: "auto" | "reduce" =
    brandKit.motion?.enabled === false ? "reduce" : "auto";

  /* ───── Legacy fallback path ───── */

  // A config the store does not render from its builder (isBuilderConfig:
  // none, or pages that are not a list, EC7) previews as the live store
  // shows it: the legacy home, or no builder page.
  if (!isBuilderConfig(v2)) {
    if (pageId === "home" && tenant.store_config?.template) {
      const LegacyTemplate = getTemplate(tenant.store_config.template);
      return (
        <StoreBaseProvider base={`/_preview/${tenantParam}`}>
          <LegacyFallbackBanner />
          {bkFontsUrl && (
             
            <link rel="stylesheet" href={bkFontsUrl} />
          )}
          <div
            data-preview="true"
            data-bk-motion={bkMotion}
            style={bkSurface}
          >
            <LegacyTemplate
              tenant={tenant}
              products={products}
              categories={categories}
            />
          </div>
          <SchneidersPreviewBridge />
        </StoreBaseProvider>
      );
    }
    return (
      <>
        <NoV2Placeholder
          pageId={pageId}
          reason="This tenant has no v2 builder config and no legacy template fallback is available for this page."
        />
        <SchneidersPreviewBridge />
      </>
    );
  }

  /* ───── v2 render path ───── */

  // The finding sections: the shop's own ads and answers. "Seen lately" is
  // different on every phone, so the canvas shows a few of the shop's
  // products where a shopper's own would stand.
  const finding = findingSettings(v2.commerce);
  const [adProducts, questions, categoryCovers] = await Promise.all([
    pageId === "home" && finding.adsShelf ? adShelfProducts(tenant.id, finding.pinnedAdProducts) : [],
    finding.questions && product ? listProductQuestions(tenant.id, product.id) : undefined,
    menuCovers(tenant.id, v2, examples),
  ]);

  // The page as the merchant built it. The live renderer shows it as the
  // live store does: a page the store fills when it has no sections (a
  // policy page, the thank-you page) shows those sections, as stand-ins the
  // editor does not edit, so a page the config lacks previews empty.
  const pageConfig: PageConfig | undefined =
    v2.pages.find((p) => p.page_id === pageId) ??
    (hasDefaultSections(pageId) ? { page_id: pageId, sections: [] } : undefined);

  if (!pageConfig) {
    return (
      <>
        <NoV2Placeholder
          pageId={pageId}
          reason="This page is not present in the tenant’s v2 config."
        />
        <SchneidersPreviewBridge />
      </>
    );
  }

  const shelves = { categories, category_product_ids: placeExamples(categoryProductIds, examples) };
  const picked = await loadPickedProducts(tenant.id, withOfferPicture(pageConfig, v2.commerce?.bundles, product?.id).sections, products, v2.commerce, shelves);

  const renderCtx = {
    // Pruned: the live renderer is a client component, so this
    // whole object is serialised into the page. Sections read only
    // the fields `toSectionTenant` keeps. Built from the config
    // being previewed (the draft when there is one): the editor
    // saves delivery fees, returns, contact and languages there, and
    // publishing makes them live, so the fees, policies and contact
    // lines shown here are the ones the merchant is about to publish.
    tenant: toSectionTenant({ ...tenant, store_config_v2: v2 }, v2.brand_kit?.identity),
    products,
    picked_products: picked,
    ...shelves,
    product,
    category,
    category_covers: categoryCovers,
    max_discount_percent: (ownCount === 0 && examples.length > 0 ? exampleMaxDiscount(examples) : maxDiscountPct) ?? undefined,
    public_stats: publicStats ?? undefined,
    finding: { ads: adProducts, seen: products.filter((p) => p.id !== product?.id).slice(0, 4), questions },
  };

  // The editor's "add section" window: every section drawn as this shop
  // would show it, on a see-through page laid over the window's cards.
  if (firstParam(sp.view) === "pictures") {
    return (
      <StoreBaseProvider base={`/_preview/${tenantParam}`}>
        <style>{"html,body{background:transparent!important;overflow:hidden}"}</style>
        {bkFontsUrl && <link rel="stylesheet" href={bkFontsUrl} />}
        <div data-preview="true" data-bk-motion="reduce" data-locale={locale} style={{ ...bkSurface, backgroundColor: "transparent" }}>
          <PreviewSectionPictures
            runtime={runtime}
            renderCtx={{ ...renderCtx, product: product ?? products[0] }}
            samples={sampleProducts(
              products,
              exampleProducts(v2.template?.pack_id, tenant.id, locale, { live: false, categories, templateId: v2.template?.direction_id }),
            )}
          />
        </div>
        <PreviewSampleCart sample={sampleCartLines(products.slice(0, 2))} />
      </StoreBaseProvider>
    );
  }

  return (
    <StoreBaseProvider base={`/_preview/${tenantParam}`}>
      {examples.length > 0 && <PreviewExamplesBar locale={locale} />}
      <PreviewBrandSurface
        initialBrandKit={brandKit}
        locale={locale}
        dataAttrs={{
          "data-tenant-slug": tenant.slug,
          "data-page-id": pageId,
          "data-breakpoint": breakpoint,
          "data-locale": locale,
        }}
      >
        <SchneidersPreviewLiveRenderer
          initialPageConfig={pageConfig}
          initialGlobals={v2.globals}
          initialRuntime={runtime}
          productsUrl={`/api/preview-products?${new URLSearchParams({ tenant: tenantParam, token: token ?? "" })}`}
          renderCtx={renderCtx}
        />
      </PreviewBrandSurface>
      <PreviewSampleCart sample={sampleCart} />
      <PreviewSettingSpot />
      <SchneidersPreviewBridge />
    </StoreBaseProvider>
  );
}

export const dynamic = "force-dynamic";

// Draft editor preview — must never be indexed even if a short-lived token
// leaks into a shared/crawled link. robots.txt is advisory; this emits an
// authoritative `noindex, nofollow` on every response from this route.
export const metadata: Metadata = {
  robots: { index: false, follow: false },
};
