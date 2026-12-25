"use client";

// The outfit look's footer: a flat burgundy end to the page with the
// shop's name as large as its side allows, the ways to reach a person, and
// the pages people look for. Every line shows only when the shop filled it in.

import { formatIraqiPhoneDisplay, resolveI18n } from "@scheniders/shared";
import { WhatsAppIcon } from "../../../helpers/primitives";
import { readsRtl } from "../../../helpers/reading";
import { StoreLink } from "../../../helpers/store-context";
import { cn } from "../../../helpers/utils";
import { resolveTenantPhone, resolveTenantWhatsapp, whatsappDigits } from "../../../helpers/whatsapp";
import { InfoPanelNewsletterForm, SOCIAL_PLATFORMS, addressLinesFor } from "../../../site_footer.parts";
import { chromeString } from "../../../helpers/chrome-strings";
import type { LookFooterProps } from "../../types";
import { Fit, posterLines } from "../../../helpers/fit";
import { OutfitShopStyle } from "./skin";
import { outfitString } from "./strings";

/** Letters in one line of the shop's name. */
const NAME_LINE = 9;

export function OutfitFooter({ props, ctx }: LookFooterProps) {
  const locale = ctx.runtime.locale;
  const rtl = readsRtl(locale);
  const name = resolveI18n(props.wordmark_i18n, locale) || ctx.tenant.business_name;
  const tagline = resolveI18n(props.tagline_i18n, locale);
  const phone = resolveTenantPhone(ctx.tenant, props.contact?.phone);
  const whatsapp = resolveTenantWhatsapp(ctx.tenant);
  const address = addressLinesFor(props.contact?.address_i18n, locale)[0];
  const socials = SOCIAL_PLATFORMS.filter(({ key }) => props.social_links?.[key]?.trim());
  const columns = props.columns.filter((c) => c.links.length > 0);
  const rights = resolveI18n(props.rights_i18n, locale) || `© ${new Date().getFullYear()} ${name}`;
  const news = props.newsletter;

  return (
    <footer data-footer-layout="t1_outfit" className={cn("t1o-footer font-bk-body", rtl && "[direction:rtl]")}>
      <OutfitShopStyle />
      <div className="t1o-footer-main">
        <p translate="no" className="t1o-footer-word font-bk-display">
          {posterLines(name, NAME_LINE, 2).map((line) => (
            <Fit key={line} text={line} />
          ))}
        </p>
        <div className="t1o-footer-reach">
          {tagline && (
            <p data-i18n-field="tagline_i18n" className="mb-2 max-w-sm leading-relaxed">
              {tagline}
            </p>
          )}
          {whatsapp && (
            <a href={`https://wa.me/${whatsappDigits(whatsapp)}`} target="_blank" rel="noopener noreferrer">
              <WhatsAppIcon className="size-6" />
              {outfitString("whatsapp", locale)}
            </a>
          )}
          {phone && (
            <a href={`tel:+${whatsappDigits(phone)}`} aria-label={outfitString("call", locale)}>
              <bdi dir="ltr" className="tabular-nums">
                {formatIraqiPhoneDisplay(phone)}
              </bdi>
            </a>
          )}
          {address && (
            <p className="mt-2 leading-relaxed">
              {outfitString("address", locale)}: {address}
            </p>
          )}
          {socials.length > 0 && (
            <p className="t1o-footer-social">
              {socials.map(({ key, label }) => (
                <a key={key} href={props.social_links?.[key]} target="_blank" rel="noopener noreferrer">
                  {label}
                </a>
              ))}
            </p>
          )}
        </div>
        {columns.length > 0 && (
          <div className="t1o-footer-cols">
            {columns.map((c, i) => (
              <nav key={i} aria-label={resolveI18n(c.heading_i18n, locale)}>
                <h2>{resolveI18n(c.heading_i18n, locale)}</h2>
                <ul>
                  {c.links.map((l) => (
                    <li key={`${l.href}-${resolveI18n(l.label_i18n, "en")}`}>
                      <StoreLink href={l.href}>{resolveI18n(l.label_i18n, locale)}</StoreLink>
                    </li>
                  ))}
                </ul>
              </nav>
            ))}
          </div>
        )}
      </div>
      {news?.enabled && (
        <div className="px-4 pb-8 lg:px-8">
          <InfoPanelNewsletterForm
            locale={locale}
            copy={news.copy_i18n ? resolveI18n(news.copy_i18n, locale) : null}
            placeholder={resolveI18n(news.placeholder_i18n, locale) || chromeString("newsletter_placeholder", locale)}
            buttonLabel={resolveI18n(news.button_i18n, locale) || chromeString("newsletter_button", locale)}
            tenantId={ctx.tenant.id}
          />
        </div>
      )}
      <div className="t1o-footer-end">
        {props.show_cod_badge && <span>{outfitString("cod", locale)}</span>}
        {props.legal?.company_name && <bdi>{props.legal.company_name}</bdi>}
        {props.legal?.business_license && (
          <span>
            {outfitString("license", locale)}: <bdi>{props.legal.business_license}</bdi>
          </span>
        )}
        <span>{rights}</span>
      </div>
    </footer>
  );
}
