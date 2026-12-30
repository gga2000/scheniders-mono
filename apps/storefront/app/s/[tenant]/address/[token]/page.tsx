import type { Metadata } from "next";
import { VoiceProvider } from "@scheniders/sections/helpers/voice";
import { AddressForm } from "@/components/storefront/AddressForm";
import { readAddressRequest } from "@/lib/address-request";
import { shopVoice } from "@/lib/global-slots";
import { requireStoreTenant } from "@/lib/route-guards";
import { storeDisplayName } from "@/lib/seo";

export const dynamic = "force-dynamic";

interface Props {
  params: Promise<{ tenant: string; token: string }>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const tenant = await requireStoreTenant((await params).tenant);
  return { title: storeDisplayName(tenant), robots: { index: false, follow: false } };
}

/**
 * Where a customer writes the right address after the driver could not find
 * them. The shop sends this link from its own WhatsApp; the page shows the
 * order's number and nothing else about it.
 */
export default async function AddressPage({ params }: Props) {
  const { tenant: tenantParam, token } = await params;
  const tenant = await requireStoreTenant(tenantParam);
  const request = await readAddressRequest(tenant.id, token, new Date());
  const locale = tenant.store_config_v2?.default_locale === "en" ? "en" : "ar";
  const voice = shopVoice(tenant.store_config_v2?.globals, locale);
  const form = (
    <AddressForm
      locale={locale}
      store={storeDisplayName(tenant)}
      token={token}
      order={request?.orderNumber ?? null}
      sent={request?.address ?? null}
    />
  );
  return (
    <main className="flex min-h-screen items-center px-4 py-10">
      {voice ? <VoiceProvider voice={voice}>{form}</VoiceProvider> : form}
    </main>
  );
}
