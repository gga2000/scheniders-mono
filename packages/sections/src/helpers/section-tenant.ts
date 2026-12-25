// =====================================================================
// toSectionTenant — the tenant sections are allowed to see
// =====================================================================
// Every section (and every helper a section calls) reads the tenant
// through `ctx.tenant`. With `RenderSection` on the server, that `ctx`
// is serialised into the RSC payload for each client section, so the
// storefront must NOT hand sections its full tenant row: `store_config_v2`
// alone is the whole page/section tree (~55 kB for a real store) and
// `store_config_v2_draft` doubles it. This helper copies exactly the
// fields sections read — the list below IS the contract; add a field here
// (and to `SectionTenant`) before reading it in a section.
//
// Fields and who reads them:
//   id                      newsletter_inline, product_reviews, site_footer,
//                           checkout_form, pdp_direct_order, order_tracker
//   business_name           site_header, site_footer, brand_story,
//                           policy_content (the policy pages' shop name)
//   branding.logo_url       site_header, site_footer
//                           Both resolve from the rendered config's brand kit
//                           identity first (the shop name and logo the merchant
//                           sets in the editor or the setup guide), then the
//                           signup columns: same order as the SEO title
//                           (apps/storefront/lib/seo.ts).
//   contact_phone           cart_summary, checkout_form, helpers/whatsapp
//   store_config.contact.{whatsapp_number,phone_number}
//                           helpers/whatsapp (every WhatsApp / call CTA, and
//                           through helpers/promise-settings whether a
//                           shopper can reach the shop)
//   store_config_v2.commerce
//                           cart_summary, checkout_form, checkout_order_summary,
//                           pdp_direct_order, product_bundles (delivery fees,
//                           discounts, bundles), order_tracker
//                           (order_status_narratives), pdp_direct_order
//                           (contact: the "who contacts you" line),
//                           order_confirmation (contact: the call card),
//                           helpers/whatsapp (contact: resolveTrackerContact;
//                           commerce.whatsapp_number: first choice for every
//                           WhatsApp CTA, last fallback for call CTAs),
//                           policy_content (shipping, returns_policy,
//                           delivery_promise, socials.email: the policy pages
//                           written from the shop's settings), and every
//                           section with a service-promise line, through
//                           helpers/promise-settings (shipping,
//                           returns_policy, delivery_promise: the door
//                           check, delivery times and return window;
//                           socials.email with the numbers: whether a
//                           returns answer may ask to be messaged):
//                           trust_strip, trust_badge_row, marquee_strip,
//                           announcement_bar, pillars_grid, feature_grid,
//                           faq_accordion, faq_contact_split,
//                           accordion_richtext, pdp_info_tabs,
//                           delivery_promise, pdp_buy_box (CodCard);
//                           road_now (helpers/road-notice): the order
//                           forms, order_tracker, delivery_promise
//   store_config_v2.enabled_locales
//                           helpers/locale-switch (site_header locale switch)
//   live_offers             cart_summary, checkout_form, checkout_order_summary,
//                           pdp_direct_order, gift_flow, through
//                           helpers/offer-basket (free delivery and discounts
//                           with a condition; the checkout charges by them)
//   slug, status, contact_email, city
//                           not read by any section today; kept because they
//                           are public scalars on `BaseTenant` (a few bytes) and
//                           the editor's product/category pickers type against it.
//   plan, settings          NEVER: private merchant data (settings holds
//                           product costs and integrations). Sending it here
//                           put it in every page's RSC payload.
// =====================================================================

import type { StoreConfigV2 } from "@scheniders/shared";
import { withRoadNow } from "@scheniders/shared/road-notice";
import type { SectionTenant } from "../types";

/** The brand kit identity fields that override the signup name and logo. */
export type SectionBrandIdentity = Pick<StoreConfigV2["brand_kit"]["identity"], "name" | "logo_url">;

/**
 * The road notices in force are found here, once a render, so no section
 * reads the clock for them and no planned one is sent to a browser.
 *
 * @param identity the brand kit identity of the config being rendered: the
 *   published config on the live store, the draft in the editor preview.
 */
export function toSectionTenant(
  tenant: SectionTenant,
  identity?: SectionBrandIdentity | null,
): SectionTenant {
  const contact = tenant.store_config?.contact;
  const v2 = tenant.store_config_v2;
  return {
    id: tenant.id,
    business_name: identity?.name?.trim() || tenant.business_name,
    slug: tenant.slug,
    status: tenant.status,
    branding: { logo_url: identity?.logo_url?.trim() || (tenant.branding?.logo_url ?? null) },
    contact_email: tenant.contact_email ?? null,
    contact_phone: tenant.contact_phone ?? null,
    city: tenant.city ?? null,
    store_config: contact
      ? {
          contact: {
            whatsapp_number: contact.whatsapp_number ?? null,
            phone_number: contact.phone_number ?? null,
          },
        }
      : null,
    store_config_v2: v2
      ? {
          commerce: withRoadNow(v2.commerce, new Date()),
          enabled_locales: v2.enabled_locales,
        }
      : null,
    live_offers: tenant.live_offers ?? null,
  };
}
