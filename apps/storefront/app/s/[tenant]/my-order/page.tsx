import type { Metadata } from "next";
import {
  CUSTOMER_ORDER_STAGES,
  resolveNarrative,
  type CustomerOrderStage,
  type LocaleCode,
  type ResolvedNarrative,
  type StoreConfigV2,
  type TrackerChannels,
} from "@scheniders/shared";
import { withRoadNow } from "@scheniders/shared/road-notice";
import { resolveTenantWhatsapp, resolveTrackerContact, whatsappDigits } from "@scheniders/sections/helpers/whatsapp";
import { V2Page } from "@/components/v2-page";
import { SchneidersPageShell } from "@/components/schneiders/page-shell";
import { NoOrder } from "@/components/order-page/no-order";
import { OrderPage } from "@/components/order-page/order-page";
import { S } from "@/components/order-page/strings";
import { listCategories } from "@/lib/queries";
import { loadOrderPage, orderPageGrants } from "@/lib/order-page";
import { requireStoreTenant, resolveStoreTenant } from "@/lib/route-guards";
import { storeDisplayName } from "@/lib/seo";
import { buildRuntimeContext, pickV2Page } from "@/lib/storefront-runtime";
import { createSupabaseServiceClient } from "@/lib/supabase/server";

type Props = { params: Promise<{ tenant: string }> };

// The shopper's own order: one browser's page, never indexed or cached.
export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const tenant = await resolveStoreTenant((await params).tenant);
  const locale = tenant?.store_config_v2?.default_locale === "en" ? "en" : "ar";
  return {
    title: tenant ? `${S.heading[locale]} — ${storeDisplayName(tenant)}` : S.heading[locale],
    robots: { index: false, follow: false },
    referrer: "no-referrer",
  };
}

type StageWords = Record<CustomerOrderStage, Pick<ResolvedNarrative, "title" | "body">>;

/** The same words the tracking page uses for each step, the shop's own first. */
function stageWords(tenant: unknown, v2: StoreConfigV2 | null, locale: LocaleCode): StageWords {
  const channels: TrackerChannels = {
    call: resolveTrackerContact(tenant),
    whatsapp: resolveTenantWhatsapp(tenant),
    confirmationSent: false,
    // Only the last line speaks of cash, and this page writes its own.
    doorCash: "none",
  };
  return Object.fromEntries(
    CUSTOMER_ORDER_STAGES.map((stage) => {
      const { title, body } = resolveNarrative(stage, locale, v2?.commerce?.order_status_narratives ?? null, channels);
      return [stage, { title, body }];
    }),
  ) as StageWords;
}

export default async function MyOrderPage({ params }: Props) {
  const tenant = await requireStoreTenant((await params).tenant);
  const v2 = tenant.store_config_v2 ?? null;
  const [data, categories] = await Promise.all([
    orderPageGrants(tenant.id).then((grants) => (grants.length > 0 ? loadOrderPage(createSupabaseServiceClient(), tenant.id, grants) : null)),
    listCategories(tenant.id),
  ]);
  const whatsapp = resolveTenantWhatsapp(tenant);
  const road_now = withRoadNow(v2?.commerce, new Date())?.road_now;
  const body = (locale: LocaleCode) =>
    data ? (
      <OrderPage tenantId={tenant.id} locale={locale} initial={data} narratives={stageWords(tenant, v2, locale)} whatsapp={whatsapp ? whatsappDigits(whatsapp) : null} road={road_now ? { road_now } : null} />
    ) : (
      <NoOrder locale={locale} />
    );

  // The store's own header and footer around it, with no sections of its own.
  const chrome = pickV2Page(v2, "track");
  if (v2 && chrome) {
    return (
      <V2Page
        v2={v2}
        page={{ ...chrome, sections: [] }}
        runtime={buildRuntimeContext({ pageId: "track", locale: v2.default_locale ?? "ar", now: new Date() })}
        renderCtx={{ tenant, products: [], categories }}
        lead={(runtime) => body(runtime.locale)}
      />
    );
  }
  return (
    <SchneidersPageShell tenant={tenant} categories={categories} showBack>
      {body("ar")}
    </SchneidersPageShell>
  );
}
