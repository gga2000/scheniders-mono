import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { RenderPage, toSectionTenant, withDefaultSections, withOfferSection } from "@scheniders/sections";
import { isBuilderConfig } from "@scheniders/shared";
import { getTenantBySlug, getTenantByCustomDomain } from "@/lib/tenant";
import { listProducts, listCategories } from "@/lib/queries";
import { optionalPart } from "@/lib/catalog-lookup";
import {
  buildRuntimeContext,
  pickV2Page,
  resolveOrderNumber,
  resolveV2PageMetadata,
} from "@/lib/storefront-runtime";
import { V2Page } from "@/components/v2-page";
import { SchneidersPageShell } from "@/components/schneiders/page-shell";
import { storeDisplayName } from "@/lib/seo";
import { storeOffersOn } from "@/lib/offer-gate";

interface Props {
  params: Promise<{ tenant: string }>;
  searchParams: Promise<{ order?: string | string[] }>;
}

function resolveTenant(tenantParam: string) {
  return tenantParam.startsWith("__domain__")
    ? getTenantByCustomDomain(tenantParam.replace("__domain__", ""))
    : getTenantBySlug(tenantParam);
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { tenant: tenantParam } = await params;
  const tenant = await resolveTenant(tenantParam);
  const v2 = tenant?.store_config_v2 ?? null;
  const locale = v2?.default_locale ?? "ar";
  const pageName = locale === "en" ? "Order received" : "طلبك وصلنا";
  return {
    title: tenant ? `${pageName} — ${storeDisplayName(tenant)}` : pageName,
    // A per-order thank-you URL is never a search result.
    robots: { index: false, follow: false },
    ...resolveV2PageMetadata(v2, "checkout_success", locale),
  };
}

/** How many products the thank-you grid can draw from — it is a "you may
 *  also like" strip, not the catalogue. */
const RELATED_POOL = 12;

export default async function CheckoutSuccessPage({
  params,
  searchParams,
}: Props) {
  const { tenant: tenantParam } = await params;
  const { order: rawOrder } = await searchParams;
  const order = resolveOrderNumber(rawOrder);
  const tenant = await resolveTenant(tenantParam);

  if (!tenant) notFound();

  // P0-4: the thank-you page is the tenant's V2 `checkout_success` page
  // (seeded as order_confirmation + product_grid) rendered in the brand
  // chrome. The order number travels through the runtime so the section can
  // print / copy / prefill it. With no sections, or no such page, it shows
  // the default order confirmation (pickV2Page, as the editor preview
  // does). A store without a builder config, or with one whose pages do not
  // read as a list (EC7), shows that same order confirmation in the
  // pre-builder chrome: the pre-builder thank-you page promised every shop's
  // shoppers a call within 30 minutes, same-day dispatch and a check before
  // paying.
  const v2 = tenant.store_config_v2 ?? null;
  const shopPage =
    pickV2Page(v2, "checkout_success") ??
    withDefaultSections({ page_id: "checkout_success", sections: [] });
  const [products, categories, offersOn] = await Promise.all([
    optionalPart(listProducts(tenant.id, { limit: RELATED_POOL }), []),
    listCategories(tenant.id),
    storeOffersOn(tenant.id),
  ]);
  // A shop with offers shows the after-order offer here even when the
  // merchant never placed the section (lib/post-purchase-deals
  // thankYouPageShowsOffers says the same to the checkout).
  const page = offersOn ? withOfferSection(shopPage) : shopPage;
  const runtime = buildRuntimeContext({
    pageId: "checkout_success",
    locale: v2?.default_locale ?? "ar",
    now: new Date(),
    orderNumber: order,
  });
  if (isBuilderConfig(v2)) {
    return (
      <V2Page
        v2={v2}
        page={page}
        runtime={runtime}
        renderCtx={{ tenant, products, categories }}
      />
    );
  }

  // No promo bar: the chrome's default one promises 24-hour delivery and a
  // first-order discount no shop set. Sections see the pruned tenant, as
  // V2Page hands it to them.
  return (
    <SchneidersPageShell tenant={tenant} categories={categories} hideBottomBar promo={null}>
      <RenderPage
        page={page}
        runtime={runtime}
        renderCtx={{ tenant: toSectionTenant(tenant), products, categories }}
      />
    </SchneidersPageShell>
  );
}
