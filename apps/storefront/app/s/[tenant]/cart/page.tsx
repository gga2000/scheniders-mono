import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { emptyCartShowsPieces } from "@scheniders/sections/looks/order-pages";
import { getTenantBySlug, getTenantByCustomDomain } from "@/lib/tenant";
import { listCategories } from "@/lib/queries";
import { loadFewProducts } from "@/lib/page-data";
import { StoreHeader } from "@/components/storefront/StoreHeader";
import { StoreFooter } from "@/components/storefront/StoreFooter";
import { CartView } from "@/components/storefront/CartView";
import { SchneidersPageShell } from "@/components/schneiders/page-shell";
import { SchneidersCartView } from "@/components/schneiders/cart-view";
import { pickV2Page, buildRuntimeContext, resolveV2PageMetadata } from "@/lib/storefront-runtime";
import { V2Page } from "@/components/v2-page";
import { NOINDEX_FOLLOW, storeDisplayName } from "@/lib/seo";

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
  const fallbackTitle = tenant ? `سلة التسوّق — ${storeDisplayName(tenant)}` : "سلة التسوّق";
  return { title: fallbackTitle, ...NOINDEX_FOLLOW, ...resolveV2PageMetadata(v2, "cart", v2?.default_locale ?? "ar") };
}

export default async function CartPage({
  params,
}: {
  params: Promise<{ tenant: string }>;
}) {
  const { tenant: tenantParam } = await params;
  const tenant = tenantParam.startsWith("__domain__")
    ? await getTenantByCustomDomain(tenantParam.replace("__domain__", ""))
    : await getTenantBySlug(tenantParam);

  if (!tenant) notFound();
  const categories = await listCategories(tenant.id);

  const v2 = tenant.store_config_v2 ?? null;
  const v2Page = pickV2Page(v2, "cart");
  if (v2 && v2Page) {
    const runtime = buildRuntimeContext({ pageId: "cart", locale: v2.default_locale ?? "ar", now: new Date() });
    const products = emptyCartShowsPieces(v2Page.sections) ? await loadFewProducts(tenant.id) : [];
    return <V2Page v2={v2} page={v2Page} runtime={runtime} renderCtx={{ tenant, products, categories }} />;
  }

  // A store without a builder config: pickV2Page fills a builder store's
  // empty cart with the cart lines and totals, so only these stores get
  // the pre-builder cart below.
  const template = tenant.store_config?.template ?? "schneiders";

  if (template === "schneiders") {
    return (
      <SchneidersPageShell tenant={tenant} categories={categories} showBack hideBottomBar>
        <SchneidersCartView tenant={tenant} />
      </SchneidersPageShell>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-zinc-50">
      <StoreHeader tenant={tenant} categories={categories} />
      <main className="flex-1 max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-12 w-full">
        <h1 className="text-3xl font-bold text-zinc-900 mb-8">سلة التسوّق</h1>
        <CartView />
      </main>
      <StoreFooter tenant={tenant} />
    </div>
  );
}
