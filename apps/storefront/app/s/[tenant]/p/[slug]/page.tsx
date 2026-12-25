import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTenantBySlug, getTenantByCustomDomain } from "@/lib/tenant";
import { listProducts, listCategories } from "@/lib/queries";
import { optionalPart } from "@/lib/catalog-lookup";
import { enforceRedirect } from "@/lib/redirects";
import { buildRuntimeContext, pickCustomPage } from "@/lib/storefront-runtime";
import { resolveI18n } from "@scheniders/shared";
import { JsonLd } from "@/components/json-ld";
import { articleJsonLd, getStorefrontBase, storeDisplayName } from "@/lib/seo";
import { storePageMetadata, storeTitle } from "@/lib/share-card";
import type { PageConfig, PageId } from "@scheniders/shared";
import { V2Page } from "@/components/v2-page";
import { pageNeedsProductAttributes } from "@scheniders/sections";

// =====================================================================
// /s/[tenant]/p/[slug] — merchant-authored custom pages (E4)
// =====================================================================
// Serves a CustomPage from `store_config_v2.custom_pages` (published) at a
// tenant-relative `/p/<slug>` URL. Honors redirects + per-page SEO meta.
// =====================================================================

interface Props {
  params: Promise<{ tenant: string; slug: string }>;
}

function resolveTenant(tenantParam: string) {
  return tenantParam.startsWith("__domain__")
    ? getTenantByCustomDomain(tenantParam.replace("__domain__", ""))
    : getTenantBySlug(tenantParam);
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { tenant: tenantParam, slug } = await params;
  const tenant = await resolveTenant(tenantParam);
  const v2 = tenant?.store_config_v2 ?? null;
  const page = pickCustomPage(v2, slug);
  if (!tenant || !page) return {};
  const locale = v2?.default_locale ?? "ar";
  const meta = page.meta;
  const title = resolveI18n(meta?.title, locale).trim() || resolveI18n(page.title, locale).trim();
  const metadata = await storePageMetadata({
    tenant,
    tenantParam,
    path: `/p/${encodeURIComponent(page.slug)}`,
    title: title || storeTitle(tenant),
    description: resolveI18n(meta?.description, locale),
    picture: meta?.og_image_url,
  });
  return {
    ...metadata,
    ...(meta?.noindex ? { robots: { index: false, follow: false } } : {}),
  };
}

export default async function CustomPage({ params }: Props) {
  const { tenant: tenantParam, slug } = await params;
  const tenant = await resolveTenant(tenantParam);
  if (!tenant) notFound();

  const v2 = tenant.store_config_v2 ?? null;
  const customPage = pickCustomPage(v2, slug);
  if (!v2 || !customPage) {
    // N3: a configured redirect for this path takes precedence over the 404.
    await enforceRedirect(v2, tenantParam, `/p/${slug}`);
    notFound();
  }

  // EC18: a custom page can contain a product_grid — fetch real products (like
  // the home page) so it isn't a silently-blank grid (the renderCtx used to
  // hardcode `products: []`). Attributes only when a section reads them.
  const [products, categories] = await Promise.all([
    optionalPart(
      listProducts(tenant.id, {
        limit: 48,
        withAttributes: pageNeedsProductAttributes(customPage.sections),
      }),
      [],
    ),
    listCategories(tenant.id),
  ]);
  const runtime = buildRuntimeContext({
    pageId: slug,
    locale: v2.default_locale ?? "ar",
    now: new Date(),
  });

  // RenderPage only reads `page.sections` + `runtime`; the custom page's
  // identity lives in `runtime.page_id` (the slug), so the PageConfig's
  // `page_id` is render-irrelevant here — cast the slug to satisfy the type.
  const page: PageConfig = {
    page_id: slug as PageId,
    sections: customPage.sections,
    meta: customPage.meta,
  };

  // A page the merchant marked as an article describes itself to search as
  // one. An ordinary custom page emits nothing extra — calling every page an
  // Article would be a claim about content nobody made.
  let article: ReturnType<typeof articleJsonLd>;
  if (customPage.article) {
    const locale = v2.default_locale ?? "ar";
    const { baseUrl } = await getStorefrontBase(tenantParam);
    article = articleJsonLd({
      headline:
        resolveI18n(customPage.meta?.title, locale).trim() ||
        resolveI18n(customPage.title, locale).trim(),
      url: `${baseUrl}/p/${encodeURIComponent(customPage.slug)}`,
      description:
        resolveI18n(customPage.article.excerpt, locale).trim() ||
        resolveI18n(customPage.meta?.description, locale).trim() ||
        undefined,
      imageUrl: customPage.article.cover_url ?? customPage.meta?.og_image_url,
      datePublished: customPage.article.published_at,
      author: customPage.article.author,
      publisherName: storeDisplayName(tenant),
    });
  }

  return (
    <>
      {article && <JsonLd data={article} />}
      <V2Page
        v2={v2}
        page={page}
        runtime={runtime}
        renderCtx={{ tenant, products, categories }}
      />
    </>
  );
}

export const dynamic = "force-dynamic";
