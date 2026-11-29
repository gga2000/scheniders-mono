import type { HealthContext, StoreConfigV2 } from "@scheniders/shared";
import { contactPageShown, type PolicyFacts } from "@scheniders/shared/policy-pages";
import {
    resolveTenantPhone,
    resolveTenantWhatsapp,
} from "@scheniders/sections/helpers/whatsapp";

/** The tenant-row fields the storefront falls back to for contact numbers. */
export interface TenantContactFields {
    store_config: unknown;
    contact_phone: string | null;
}

/** The tenant as the storefront's contact helpers read it, for this config. */
function contactShape(tenant: TenantContactFields | undefined, config: Pick<StoreConfigV2, "commerce">) {
    return {
        store_config: tenant?.store_config ?? null,
        contact_phone: tenant?.contact_phone ?? null,
        store_config_v2: { commerce: config.commerce },
    };
}

/**
 * The WhatsApp and call numbers the storefront will actually show for this
 * config, resolved with the storefront's own helpers. The health checks need
 * them because older stores keep their numbers in Settings/signup fields
 * outside `StoreConfigV2`; reading the config alone flagged numbers the store
 * was already showing.
 */
export function healthContextFor(
    tenant: TenantContactFields,
    config: Pick<StoreConfigV2, "commerce">,
): HealthContext {
    const like = contactShape(tenant, config);
    const seo = (tenant.store_config as { seo?: { og_image_url?: unknown } } | null)?.seo;
    return {
        whatsapp: resolveTenantWhatsapp(like),
        phone: resolveTenantPhone(like),
        // The storefront falls back to the legacy SEO share image
        // (storeOgImage), so it counts as set.
        ogImage: typeof seo?.og_image_url === "string" ? seo.og_image_url : null,
    };
}

/**
 * What the policy pages are written from for this config, exactly as the
 * storefront's policy_content reads it: the shop name the header shows
 * (brand kit name, else the signup name), the commerce settings being
 * edited, the WhatsApp and call numbers the footer shows, and whether
 * /contact shows the config's own contact page.
 */
export function policyFactsFor(
    tenant: { business_name: string; contact_fields?: TenantContactFields },
    config: Pick<StoreConfigV2, "commerce" | "brand_kit" | "pages">,
): PolicyFacts {
    const like = contactShape(tenant.contact_fields, config);
    return {
        shopName: config.brand_kit?.identity?.name?.trim() || tenant.business_name,
        commerce: config.commerce,
        whatsapp: resolveTenantWhatsapp(like),
        phone: resolveTenantPhone(like),
        contactPage: contactPageShown(config),
    };
}
