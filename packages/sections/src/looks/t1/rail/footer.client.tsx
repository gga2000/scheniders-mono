"use client";

// The rail look's footer: the far wall of the dressing room, in the deep
// olive, with the rail along its top. The shop's name large, then how to
// reach it, its pages, its address. A line shows only when it is filled in.

import { formatIraqiPhoneDisplay, resolveI18n } from "@scheniders/shared";
import { MaterialIcon, WhatsAppIcon } from "../../../helpers/primitives";
import { chromeString } from "../../../helpers/chrome-strings";
import { readsRtl } from "../../../helpers/reading";
import { StoreLink } from "../../../helpers/store-context";
import { cn } from "../../../helpers/utils";
import { resolveTenantPhone, resolveTenantWhatsapp, whatsappDigits } from "../../../helpers/whatsapp";
import { InfoPanelNewsletterForm, SOCIAL_PLATFORMS, addressLinesFor } from "../../../site_footer.parts";
import type { LookFooterProps } from "../../types";
import { RailLine, RailStyle } from "./parts";
import { railString } from "./strings";

const FOCUS = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bk-on-secondary";
const LINK = cn("flex w-fit min-h-11 items-center gap-2 font-bk-body text-[15px] decoration-1 underline-offset-8 hover:underline", FOCUS);

export function RailFooter({ props, ctx }: LookFooterProps) {
  const locale = ctx.runtime.locale;
  const rtl = readsRtl(locale);
  const name = resolveI18n(props.wordmark_i18n, locale).trim() || ctx.tenant.business_name;
  const tagline = resolveI18n(props.tagline_i18n, locale).trim();
  const whatsapp = resolveTenantWhatsapp(ctx.tenant);
  const phone = resolveTenantPhone(ctx.tenant, props.contact?.phone);
  const address = addressLinesFor(props.contact?.address_i18n, locale)[0];
  const socials = SOCIAL_PLATFORMS.filter(({ key }) => props.social_links?.[key]?.trim());
  const columns = props.columns.filter((c) => c.links.length > 0);
  const rights = resolveI18n(props.rights_i18n, locale).trim() || `© ${new Date().getFullYear()} ${ctx.tenant.business_name}`;
  const news = props.newsletter;
  const legal = [
    { label: railString("legal_name", locale), value: props.legal?.company_name },
    { label: railString("licence", locale), value: props.legal?.business_license },
  ].filter((l) => l.value?.trim());

  return (
    <footer className={cn("relative bg-bk-secondary text-bk-on-secondary", rtl ? "[direction:rtl] text-right" : "text-left")}>
      <RailStyle />
      <RailLine />
      {/* The foot leaves room for a fixed order bar on a phone. */}
      <div className="mx-auto max-w-[calc(var(--look-room,80rem)+2rem)] px-5 pb-[calc(6rem+env(safe-area-inset-bottom,0px))] pt-14 lg:px-8 lg:pb-14 lg:pt-24">
        <div className="lg:grid lg:grid-cols-[5fr_7fr] lg:gap-20">
          <div>
            <p translate="no" className="text-balance font-bk-display text-[46px] leading-[1.5] lg:text-[72px] lg:leading-[1.35]">
              {name}
            </p>
            {tagline && (
              <p data-i18n-field="tagline_i18n" className="mt-2 max-w-[34ch] font-bk-body text-base leading-[1.9] opacity-85">
                {tagline}
              </p>
            )}
            {(whatsapp || phone) && (
              <div className="mt-7 flex flex-col items-start gap-2">
                {whatsapp && (
                  <a
                    href={`https://wa.me/${whatsappDigits(whatsapp)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={cn("inline-flex min-h-12 items-center gap-2.5 bg-bk-surface px-6 font-bk-body text-[15px] font-medium text-bk-ink transition-opacity duration-bk-fast hover:opacity-90", FOCUS)}
                  >
                    <WhatsAppIcon shadow={false} className="h-5 w-5" />
                    {railString("whatsapp", locale)}
                  </a>
                )}
                {phone && (
                  <a href={`tel:+${whatsappDigits(phone)}`} className={LINK}>
                    <MaterialIcon name="call" className="text-xl" />
                    {railString("call", locale)}
                    <bdi className="tabular-nums opacity-80">{formatIraqiPhoneDisplay(phone)}</bdi>
                  </a>
                )}
              </div>
            )}
            {address && (
              <div className="mt-5 max-w-[40ch] font-bk-body text-[15px] leading-[1.9]">
                <p>{address}</p>
                <a
                  href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={LINK}
                >
                  <MaterialIcon name="location_on" className="text-xl" />
                  {railString("map", locale)}
                </a>
              </div>
            )}
          </div>

          <div className="mt-12 grid grid-cols-2 gap-x-6 gap-y-10 lg:mt-6 lg:grid-cols-3">
            {columns.map((c, i) => {
              const heading = resolveI18n(c.heading_i18n, locale);
              return (
                <nav key={i} aria-label={heading || undefined}>
                  {heading && <p className="mb-2 font-bk-display text-[21px] leading-[1.6]">{heading}</p>}
                  <ul>
                    {c.links.map((l) => (
                      <li key={`${l.href}-${l.label_i18n.ar ?? l.label_i18n.en}`}>
                        <StoreLink href={l.href} className={cn(LINK, "opacity-85 hover:opacity-100")}>
                          {resolveI18n(l.label_i18n, locale)}
                        </StoreLink>
                      </li>
                    ))}
                  </ul>
                </nav>
              );
            })}
          </div>
        </div>

        {news?.enabled && (
          <InfoPanelNewsletterForm
            locale={locale}
            copy={resolveI18n(news.copy_i18n, locale) || null}
            placeholder={resolveI18n(news.placeholder_i18n, locale) || chromeString("newsletter_placeholder", locale)}
            buttonLabel={resolveI18n(news.button_i18n, locale) || chromeString("newsletter_button", locale)}
            tenantId={ctx.tenant.id}
          />
        )}

        <div className="mt-12 flex flex-col gap-4 border-t border-bk-on-secondary/20 pt-6 font-bk-body text-sm lg:mt-20 lg:flex-row lg:items-center lg:justify-between">
          {props.show_cod_badge && (
            <p className="flex flex-wrap gap-x-6 gap-y-1">
              <span>{railString("cod", locale)}</span>
              <span>{railString("delivery", locale)}</span>
            </p>
          )}
          {socials.length > 0 && (
            <div className="-mx-3 flex">
              {socials.map(({ key, label, path }) => (
                <a
                  key={key}
                  href={props.social_links?.[key]}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={label}
                  className={cn("inline-flex h-11 w-11 items-center justify-center hover:opacity-70", FOCUS)}
                >
                  <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true">
                    <path d={path} />
                  </svg>
                </a>
              ))}
            </div>
          )}
          {legal.length > 0 && (
            <dl className="flex flex-wrap gap-x-6 gap-y-1 opacity-80">
              {legal.map((l) => (
                <div key={l.label} className="flex gap-1.5">
                  <dt>{l.label}:</dt>
                  <dd>
                    <bdi>{l.value}</bdi>
                  </dd>
                </div>
              ))}
            </dl>
          )}
          <p className="opacity-80">{rights}</p>
        </div>
      </div>
    </footer>
  );
}
