import { formatIraqiPhoneDisplay, resolveI18n } from "@scheniders/shared";
import type { LookFooterProps } from "../../types";
import { readsRtl } from "../../../helpers/reading";
import { resolveTenantPhone, resolveTenantWhatsapp, whatsappDigits } from "../../../helpers/whatsapp";
import { SOCIAL_PLATFORMS, addressLinesFor } from "../../../site_footer.parts";

/** Everything a footer of these looks may print, resolved for the shopper's
 *  language; anything the merchant has not set is empty and is not drawn. */
export function footerData({ props, ctx }: LookFooterProps) {
  const locale = ctx.runtime.locale;
  const legalName = ctx.tenant.business_name;
  const phone = resolveTenantPhone(ctx.tenant, props.contact?.phone);
  const whatsapp = resolveTenantWhatsapp(ctx.tenant);
  return {
    locale,
    rtl: readsRtl(locale),
    name: resolveI18n(props.wordmark_i18n, locale) || legalName,
    tagline: resolveI18n(props.tagline_i18n, locale),
    columns: props.columns.map((col) => ({
      heading: resolveI18n(col.heading_i18n, locale),
      links: col.links.map((l) => ({ href: l.href, label: resolveI18n(l.label_i18n, locale) })),
    })),
    phone: phone ? { text: formatIraqiPhoneDisplay(phone), href: `tel:+${whatsappDigits(phone)}` } : null,
    whatsappHref: whatsapp ? `https://wa.me/${whatsappDigits(whatsapp)}` : null,
    address: addressLinesFor(props.contact?.address_i18n, locale),
    company: props.legal?.company_name ?? "",
    license: props.legal?.business_license ?? "",
    socials: SOCIAL_PLATFORMS.flatMap(({ key, label, path }) => {
      const href = props.social_links?.[key]?.trim();
      return href ? [{ key, label, path, href }] : [];
    }),
    newsletter: props.newsletter?.enabled ? props.newsletter : null,
    tenantId: ctx.tenant.id,
    rights: resolveI18n(props.rights_i18n, locale) || `© ${new Date().getFullYear()} ${legalName}`,
  };
}

export type FooterData = ReturnType<typeof footerData>;
