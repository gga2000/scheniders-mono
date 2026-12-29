// =====================================================================
// Promise settings — what a section decides its promise lines from
// =====================================================================
// Every line that promises a service (the door check, a delivery time, a
// return window) is decided at render time by one shared rule
// (@scheniders/shared/service-promises) from the store's own settings:
// the commerce config of the config being rendered — the published one on
// the live store, the draft in the editor preview (toSectionTenant) — and
// whether a shopper can reach the shop, by the rule its policy pages
// decide it with (canReachShop), so no answer asks a shopper to message a
// shop they have no way to reach.
// =====================================================================

import type { LocaleCode } from "@scheniders/shared";
import {
  canReachShop,
  returnWindowDays,
  type PromiseSettings,
  type ShopContact,
} from "@scheniders/shared/service-promises";
import type { SectionTenant } from "../types";
import { formatCount, type CountForms } from "./format";
import { resolveTenantPhone, resolveTenantWhatsapp } from "./whatsapp";

/** How a shopper can reach the shop: the WhatsApp and call numbers every
 *  button of the store resolves, and the email in its commerce settings.
 *  The policy pages link them (policy_content); promiseSettingsOf decides
 *  from them whether a line may ask the shopper to message the shop. */
export function shopContactOf(tenant: SectionTenant): ShopContact {
  return {
    commerce: tenant.store_config_v2?.commerce,
    whatsapp: resolveTenantWhatsapp(tenant),
    phone: resolveTenantPhone(tenant),
  };
}

/** The settings a section's promise lines are decided from. A render
 *  without a tenant (a bare preview) has none: nothing is promised, and
 *  no one is asked to message the shop. */
export function promiseSettingsOf(tenant: SectionTenant | null | undefined): PromiseSettings {
  if (!tenant) return undefined;
  return { ...tenant.store_config_v2?.commerce, reachable: canReachShop(shopContactOf(tenant)) };
}

const RETURN_WINDOW: Record<LocaleCode, CountForms> = {
  ar: {
    one: "إرجاع خلال يوم واحد",
    two: "إرجاع خلال يومين",
    few: "إرجاع خلال {count} أيام",
    many: "إرجاع خلال {count} يوم",
    other: "إرجاع خلال {count} يوم",
  },
  en: { one: "{count}-day returns", other: "{count}-day returns" },
  ku: { other: "گەڕاندنەوە لە ماوەی {count} ڕۆژدا" },
};

/** The short return-window line the checkout's pills and the product
 *  page's order box show («إرجاع خلال 7 أيام», "7-day returns"), for the
 *  window the policy pages and the FAQ name (returnWindowDays): null while
 *  the shop set none in whole days. */
export function returnWindowLabel(settings: PromiseSettings, locale: LocaleCode): string | null {
  const days = returnWindowDays(settings);
  if (days === null) return null;
  return formatCount(days, locale, RETURN_WINDOW[locale]);
}
