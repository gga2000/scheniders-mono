import type { Metadata } from "next";
import { cookies, headers } from "next/headers";
import { notFound } from "next/navigation";
import { LOCALE_COOKIE, resolveVisitorLocale, type LocaleCode } from "@scheniders/shared";
import { toSectionTenant } from "@scheniders/sections/helpers/section-tenant";
import { resolveTenantWhatsapp } from "@scheniders/sections/helpers/whatsapp";
import { priceListCss, priceListDay, priceListString, type PriceListSheet } from "@scheniders/sections/price-list";
import { PRICE_LIST_FONTS } from "@scheniders/sections/price-list/fonts";
import { RetailPriceList, WholesalePriceList } from "@scheniders/sections/price-list/store";
import { PriceListOpened } from "@/components/price-list-opened";
import { isQuietViewRequest } from "@/lib/draft-view";
import { readPriceList, storeColour } from "@/lib/price-list";
import { priceListCover, priceListSharePicture } from "@/lib/price-list-cover";
import { requireStoreTenant } from "@/lib/route-guards";
import { getStorefrontBase, storeDisplayName } from "@/lib/seo";
import { shareCard } from "@/lib/share-card";
import type { Tenant } from "@/lib/types";

export const dynamic = "force-dynamic";

interface Props {
  params: Promise<{ tenant: string; code: string }>;
}

async function visitorLocale(tenant: Tenant): Promise<LocaleCode> {
  return resolveVisitorLocale({
    enabledLocales: tenant.store_config_v2?.enabled_locales,
    defaultLocale: tenant.store_config_v2?.default_locale,
    cookieLocale: (await cookies()).get(LOCALE_COOKIE)?.value,
    acceptLanguage: (await headers()).get("accept-language"),
  });
}

/** What the chat shows under the link. Only people who were sent it find it. */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { tenant: tenantParam, code } = await params;
  const tenant = await requireStoreTenant(tenantParam);
  const locale = await visitorLocale(tenant);
  const list = await readPriceList(tenant.id, code, locale);
  if (!list) return {};
  const wholesale = list.kind === "wholesale";
  const title = `${priceListString(wholesale ? "wholesale" : "title", locale)} · ${storeDisplayName(tenant)}`;
  const description = priceListString(wholesale ? "wholesaleDated" : "dated", locale, { day: priceListDay(new Date(), locale) });
  const { baseUrl } = await getStorefrontBase(tenantParam);
  return {
    title: { absolute: title },
    description,
    ...shareCard({ tenant, title, description, picture: priceListSharePicture(baseUrl, code, priceListCover(tenant, list)) }),
    robots: { index: false, follow: false },
  };
}

/** The shop's price list as its customers open it (public.price_lists). */
export default async function PriceListPage({ params }: Props) {
  const { tenant: tenantParam, code } = await params;
  const tenant = await requireStoreTenant(tenantParam);
  const locale = await visitorLocale(tenant);
  const list = await readPriceList(tenant.id, code, locale);
  if (!list) notFound();

  const sheet: PriceListSheet = {
    look: list.look,
    kind: list.kind,
    locale,
    shop: {
      name: storeDisplayName(tenant),
      logo: toSectionTenant(tenant, tenant.store_config_v2?.brand_kit?.identity).branding.logo_url ?? null,
      colour: storeColour(tenant),
    },
    day: priceListDay(new Date(), locale),
    entries: list.entries,
    fontClass: PRICE_LIST_FONTS[list.look],
  };
  const merchantView = Boolean(tenant.is_draft_view) || (await isQuietViewRequest());

  return (
    <main className="mx-auto max-w-[520px]">
      <style dangerouslySetInnerHTML={{ __html: priceListCss(list.look) }} />
      {!merchantView && <PriceListOpened tenantId={tenant.id} code={code} />}
      {list.kind === "wholesale" ? (
        <WholesalePriceList sheet={sheet} products={list.products} phone={resolveTenantWhatsapp(tenant)} />
      ) : (
        <RetailPriceList sheet={sheet} products={list.products} />
      )}
    </main>
  );
}
