import type { Metadata } from "next";
import { resolveI18n } from "@scheniders/shared";
import { resolveStoreTenant, requireStoreTenant } from "@/lib/route-guards";
import { listProducts, listCategories } from "@/lib/queries";
import {
  pickV2Page,
  buildRuntimeContext,
  resolveSearchQuery,
  resolveV2PageMetadata,
} from "@/lib/storefront-runtime";
import { V2Page } from "@/components/v2-page";
import { SchneidersPageShell } from "@/components/schneiders/page-shell";
import { PageHeader } from "@/components/schneiders/content-page";
import { SchneidersSearchView } from "@/components/schneiders/search-view";
import { NOINDEX_FOLLOW, storeDisplayName } from "@/lib/seo";

interface Props {
  params: Promise<{ tenant: string }>;
  searchParams: Promise<{ q?: string | string[] }>;
}

export async function generateMetadata({
  params,
  searchParams,
}: Props): Promise<Metadata> {
  const [{ tenant: tenantParam }, { q: rawQuery }] = await Promise.all([
    params,
    searchParams,
  ]);
  const tenant = await resolveStoreTenant(tenantParam);
  const v2 = tenant?.store_config_v2 ?? null;
  const locale = v2?.default_locale ?? "ar";
  const query = resolveSearchQuery(rawQuery);
  const search = resolveI18n({ ar: "بحث", en: "Search", ku: "گەڕان" }, locale);
  const pageName = query ? `${search}: ${query}` : search;
  return {
    title: tenant ? `${pageName} — ${storeDisplayName(tenant)}` : pageName,
    ...resolveV2PageMetadata(v2, "search", locale),
    // Search is a tool, not a landing page, with a query or without one.
    ...NOINDEX_FOLLOW,
  };
}

export default async function SearchPage({ params, searchParams }: Props) {
  const [{ tenant: tenantParam }, { q: rawQuery }] = await Promise.all([
    params,
    searchParams,
  ]);
  // The tenant layout already 404'd an unknown store, above the skeleton.
  const tenant = await requireStoreTenant(tenantParam);

  const query = resolveSearchQuery(rawQuery);

  // The whole visible catalogue: search_results_grid filters it server-side
  // from runtime.search_query, so a capped fetch would silently hide matches.
  const [products, categories] = await Promise.all([
    listProducts(tenant.id, { withAttributes: true }),
    listCategories(tenant.id),
  ]);

  const v2 = tenant.store_config_v2 ?? null;
  const v2Page = pickV2Page(v2, "search");
  if (v2 && v2Page) {
    const runtime = buildRuntimeContext({
      pageId: "search",
      locale: v2.default_locale ?? "ar",
      now: new Date(),
      searchQuery: query,
    });
    return (
      <V2Page
        v2={v2}
        page={v2Page}
        runtime={runtime}
        renderCtx={{ tenant, products, categories }}
      />
    );
  }
  const wa = tenant.store_config?.contact?.whatsapp_number ?? null;

  return (
    <SchneidersPageShell
      tenant={tenant}
      categories={categories}
      showBack
      promo="✨ Search 10,000+ products"
    >
      <PageHeader
        title="Search"
        subtitle="Find what you're looking for."
        color="butter"
      />
      <SchneidersSearchView
        products={products}
        whatsappNumber={wa}
        schneidersConfig={tenant.store_config?.schneiders ?? null}
      />
    </SchneidersPageShell>
  );
}
