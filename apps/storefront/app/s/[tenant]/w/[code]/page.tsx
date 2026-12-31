import type { Metadata, Viewport } from "next";
import { resolveTenantWhatsapp, whatsappLink } from "@scheniders/sections/helpers/whatsapp";
import { FERMI_FONTS } from "@/app/fonts/fermi-display";
import { ClosedLink } from "@/components/shop-link/closed-link";
import type { ShopTab } from "@/components/shop-link/shop-context";
import { ShopPage } from "@/components/shop-link/shop-page";
import { requireStoreTenant } from "@/lib/route-guards";
import { storeDisplayName } from "@/lib/seo";
import { shareCard } from "@/lib/share-card";
import { readShopPage } from "@/lib/shop-link/read";
import { SHOP_WORDS, type ShopLocale } from "@/lib/shop-link/words";
import type { Tenant } from "@/lib/types";

// One shop's prices and account, at this minute: never cached, never indexed.
export const dynamic = "force-dynamic";
export const viewport: Viewport = { themeColor: "#1d1715" };

interface Props {
  params: Promise<{ tenant: string; code: string }>;
  searchParams: Promise<{ see?: string | string[] }>;
}

const localeOf = (tenant: Tenant): ShopLocale => (tenant.store_config_v2?.default_locale === "en" ? "en" : "ar");
const placeOf = (see: string | string[] | undefined): ShopTab => (see === "account" || see === "lists" ? see : "goods");

/** What a chat shows under the link: whose goods, and never whose page or a number. A closed link looks the same. */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const tenant = await requireStoreTenant((await params).tenant);
  const words = SHOP_WORDS[localeOf(tenant)];
  const title = `${words.title} · ${storeDisplayName(tenant)}`;
  return {
    title: { absolute: title },
    description: words.about,
    ...shareCard({ tenant, title, description: words.about }),
    robots: { index: false, follow: false },
    referrer: "no-referrer",
  };
}

/** A wholesale shop's own page (public.wholesale_link_open): whoever has the link is the shop. */
export default async function WholesaleShopPage({ params, searchParams }: Props) {
  const [{ tenant: tenantParam, code }, { see }] = await Promise.all([params, searchParams]);
  const tenant = await requireStoreTenant(tenantParam);
  const page = await readShopPage(tenant.id, code);
  const store = storeDisplayName(tenant);
  const locale = localeOf(tenant);
  const whatsapp = resolveTenantWhatsapp(tenant);
  return (
    <div className={FERMI_FONTS}>
      {page ? (
        <ShopPage page={page} store={store} tenantId={tenant.id} code={code} locale={locale} whatsapp={whatsapp} first={placeOf(see)} />
      ) : (
        <ClosedLink store={store} locale={locale} href={whatsappLink(whatsapp, SHOP_WORDS[locale].closed)} />
      )}
    </div>
  );
}
