"use client";

// The Lapis footer: the shop's name, how to reach a person, every page, and
// the facts the merchant filled in. A row with no data is not drawn.

import Image from "next/image";
import { formatIraqiPhoneDisplay, resolveI18n } from "@scheniders/shared";
import { chromeString } from "../../../helpers/chrome-strings";
import { isOptimizableImageHost } from "../../../helpers/image";
import { MaterialIcon, WhatsAppOutlineIcon } from "../../../helpers/primitives";
import { readsRtl } from "../../../helpers/reading";
import { StoreLink } from "../../../helpers/store-context";
import { cn, PRESSABLE } from "../../../helpers/utils";
import { resolveTenantPhone, resolveTenantWhatsapp, whatsappDigits } from "../../../helpers/whatsapp";
import { InfoPanelNewsletterForm, SOCIAL_PLATFORMS, addressLinesFor } from "../../../site_footer.parts";
import type { LookFooterProps } from "../../types";
import { lapisString } from "./strings";

export function LapisFooter({ props, ctx }: LookFooterProps) {
  const locale = ctx.runtime.locale;
  const name = (props.wordmark_i18n && resolveI18n(props.wordmark_i18n, locale)) || ctx.tenant.business_name;
  const logo = props.logo_image_url || ctx.tenant.branding?.logo_url || null;
  const tagline = resolveI18n(props.tagline_i18n, locale);
  const whatsapp = resolveTenantWhatsapp(ctx.tenant);
  const phone = resolveTenantPhone(ctx.tenant, props.contact?.phone);
  const address = addressLinesFor(props.contact?.address_i18n, locale)[0];
  const socials = SOCIAL_PLATFORMS.filter(({ key }) => props.social_links?.[key]?.trim());
  const newsletter = props.newsletter;
  const legal = [
    { label: lapisString("legal_name", locale), value: props.legal?.company_name },
    { label: lapisString("licence", locale), value: props.legal?.business_license },
  ].filter((l) => l.value?.trim());
  const rights = resolveI18n(props.rights_i18n, locale) || `© ${new Date().getFullYear()} ${ctx.tenant.business_name}`;

  // Written out, because the page takes a line's own side from its first
  // letter, and an Arabic shop name would leave the English column.
  const side = readsRtl(locale) ? "text-right" : "text-left";

  return (
    <footer data-footer-layout="t1_lapis" className={cn("lz-footer text-bk-ink", readsRtl(locale) && "[direction:rtl]")}>
      {/* The space at the foot keeps the last line clear of a sticky bar. */}
      <div className="mx-auto max-w-[var(--look-room,72rem)] px-5 pb-[calc(6.5rem+env(safe-area-inset-bottom,0px))] pt-14 md:px-8 md:pb-14 md:pt-20 xl:px-0">
        <div className="grid gap-y-12 lg:grid-cols-[5fr_7fr] lg:gap-x-16">
          <div>
            {logo && (
              <Image src={logo} alt="" width={56} height={56} sizes="56px" unoptimized={!isOptimizableImageHost(logo)} className="mb-4 h-14 w-14 rounded-bk-input object-cover" />
            )}
            <p translate="no" className={cn("lz-title text-balance text-[2.5rem] font-medium leading-[1.3] md:text-[3.25rem]", side)}>
              {name}
            </p>
            {tagline && (
              <p data-i18n-field="tagline_i18n" className="mt-2 max-w-[34ch] font-bk-body text-base leading-[1.8] text-bk-ink-soft">
                {tagline}
              </p>
            )}
            {(whatsapp || phone) && (
              <div className="mt-6 flex flex-wrap gap-3">
                {whatsapp && (
                  <a
                    href={`https://wa.me/${whatsappDigits(whatsapp)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={cn("inline-flex min-h-12 items-center gap-2.5 rounded-bk-input bg-bk-primary px-5 font-bk-body text-[0.9375rem] font-semibold text-bk-on-primary", PRESSABLE)}
                  >
                    <WhatsAppOutlineIcon className="h-5 w-5" />
                    {lapisString("whatsapp", locale)}
                  </a>
                )}
                {phone && (
                  <a
                    href={`tel:+${whatsappDigits(phone)}`}
                    className={cn("lz-quiet-button inline-flex min-h-12 items-center gap-2.5 px-5 font-bk-body text-[0.9375rem] font-semibold", PRESSABLE)}
                  >
                    <MaterialIcon name="call" className="text-xl" />
                    <bdi className="tabular-nums">{formatIraqiPhoneDisplay(phone)}</bdi>
                  </a>
                )}
              </div>
            )}
            {address && (
              <p className="mt-6 max-w-[34ch] font-bk-body text-[0.9375rem] leading-[1.8]">
                {address}{" "}
                <a
                  href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-11 items-center whitespace-nowrap font-semibold text-bk-primary underline decoration-1 underline-offset-[6px]"
                >
                  {lapisString("map", locale)}
                </a>
              </p>
            )}
            {socials.length > 0 && (
              <div className="mt-5 flex flex-wrap gap-2">
                {socials.map(({ key, label, path }) => (
                  <a
                    key={key}
                    href={props.social_links?.[key]}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={label}
                    className={cn("lz-quiet-button lz-round inline-flex h-11 w-11 items-center justify-center", PRESSABLE)}
                  >
                    <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true">
                      <path d={path} />
                    </svg>
                  </a>
                ))}
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-x-6 gap-y-9 sm:grid-cols-3">
            {props.columns.map((col, i) => (
              <nav key={i} aria-label={resolveI18n(col.heading_i18n, locale)}>
                <p className="mb-1.5 font-bk-body text-lg font-semibold">{resolveI18n(col.heading_i18n, locale)}</p>
                <ul>
                  {col.links.map((l) => (
                    <li key={l.href}>
                      <StoreLink href={l.href} className="lz-foot-link flex min-h-11 w-fit items-center font-bk-body text-[0.9375rem] text-bk-ink-soft">
                        {resolveI18n(l.label_i18n, locale)}
                      </StoreLink>
                    </li>
                  ))}
                </ul>
              </nav>
            ))}
          </div>
        </div>

        {newsletter?.enabled && (
          <InfoPanelNewsletterForm
            locale={locale}
            copy={newsletter.copy_i18n ? resolveI18n(newsletter.copy_i18n, locale) : null}
            placeholder={resolveI18n(newsletter.placeholder_i18n, locale) || chromeString("newsletter_placeholder", locale)}
            buttonLabel={resolveI18n(newsletter.button_i18n, locale) || chromeString("newsletter_button", locale)}
            tenantId={ctx.tenant.id}
          />
        )}

        <div className="mt-12 flex flex-col gap-x-8 gap-y-2 font-bk-body text-sm leading-relaxed text-bk-ink-soft md:mt-16 md:flex-row md:flex-wrap md:items-baseline md:justify-between">
          {props.show_cod_badge && <p className="text-bk-ink">{chromeString("cash_on_delivery", locale)}</p>}
          {legal.map((l) => (
            <p key={l.label}>
              {l.label}: <bdi className="tabular-nums">{l.value}</bdi>
            </p>
          ))}
          <p className={side}>{rights}</p>
        </div>
      </div>
    </footer>
  );
}
