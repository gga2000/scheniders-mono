import type { ReactNode } from "react";
import type { LocaleCode } from "@scheniders/shared";
import { speaker } from "@scheniders/shared/voice";
import { SchneidersPageShell } from "@/components/schneiders/page-shell";
import { V2Page } from "@/components/v2-page";
import { globalSlotInstance, shopVoice } from "@/lib/global-slots";
import { buildRuntimeContext, pickV2Page } from "@/lib/storefront-runtime";
import type { Category, Tenant } from "@/lib/types";

/** The store's own header and footer around a page no shop builds itself: a customer's order, a basket. */
export function StoreFrame({ tenant, categories, quiet = false, children }: {
  tenant: Tenant;
  categories: Category[];
  /** The customer came to finish one thing: no offers above it, no bar of the store's below it. */
  quiet?: boolean;
  /** The page, in the visitor's language. `voice` says the app's own lines the way the shop speaks. */
  children: (locale: LocaleCode, voice: (line: string) => string) => ReactNode;
}) {
  const v2 = tenant.store_config_v2 ?? null;
  const page = pickV2Page(v2, "track");
  if (!v2 || !page) {
    return (
      <SchneidersPageShell tenant={tenant} categories={categories} showBack hideBottomBar={quiet}>
        {children("ar", speaker(undefined))}
      </SchneidersPageShell>
    );
  }
  const offers = globalSlotInstance(v2.globals, "promo_bar");
  const globals = quiet ? { ...v2.globals, promo_bar: offers ? { ...offers, enabled: false } : undefined, sticky_bottom_bar: undefined } : v2.globals;
  return (
    <V2Page
      v2={{ ...v2, globals }}
      page={{ ...page, sections: [] }}
      runtime={buildRuntimeContext({ pageId: "track", locale: v2.default_locale ?? "ar", now: new Date() })}
      renderCtx={{ tenant, products: [], categories }}
      lead={({ locale }) => children(locale, speaker(shopVoice(v2.globals, locale)))}
    />
  );
}
