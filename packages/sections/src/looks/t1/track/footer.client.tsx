"use client";

// =====================================================================
// Track look — footer
// =====================================================================
// The ground beside the track: near black, cut into lanes by the same painted
// lines. How to reach the shop first, then its pages, its address and
// accounts, and its name painted across the last lane. Only what the
// merchant filled in is drawn.
// =====================================================================

import Image from "next/image";
import type { CSSProperties } from "react";
import { cn, formatIraqiPhoneDisplay, resolveI18n } from "@scheniders/shared";
import type { LookFooterProps } from "../../types";
import { chromeString } from "../../../helpers/chrome-strings";
import { isOptimizableImageHost } from "../../../helpers/image";
import { MaterialIcon, WhatsAppIcon } from "../../../helpers/primitives";
import { readsRtl } from "../../../helpers/reading";
import { StoreLink } from "../../../helpers/store-context";
import { resolveTenantPhone, resolveTenantWhatsapp, whatsappDigits } from "../../../helpers/whatsapp";
import { InfoPanelNewsletterForm, SOCIAL_PLATFORMS, addressLinesFor } from "../../../site_footer.parts";
import { trackString } from "./strings";

export function TrackFooter({ props, ctx }: LookFooterProps) {
  const locale = ctx.runtime.locale;
  const rtl = readsRtl(locale);
  const wordmark = (props.wordmark_i18n ? resolveI18n(props.wordmark_i18n, locale) : "") || ctx.tenant.business_name;
  const logo = props.logo_image_url || ctx.tenant.branding?.logo_url || null;
  const tagline = resolveI18n(props.tagline_i18n, locale);
  const wa = resolveTenantWhatsapp(ctx.tenant);
  const phone = resolveTenantPhone(ctx.tenant, props.contact?.phone);
  const address = addressLinesFor(props.contact?.address_i18n, locale)[0] ?? null;
  const socials = SOCIAL_PLATFORMS.filter(({ key }) => Boolean(props.social_links?.[key]?.trim()));
  const columns = props.columns.filter((c) => c.links.length > 0);
  const newsletter = props.newsletter;
  const rights = resolveI18n(props.rights_i18n, locale) || `© ${new Date().getFullYear()} ${ctx.tenant.business_name}`;

  return (
    <footer className={cn("tk-foot", rtl && "[direction:rtl]")}>
      <div className="tk-foot-grid">
        <div className="tk-foot-cell">
          {tagline && (
            <p data-i18n-field="tagline_i18n" className="tk-foot-tag">
              {tagline}
            </p>
          )}
          {props.show_cod_badge && (
            <ul className="tk-foot-facts">
              <li>
                <MaterialIcon name="payments" className="text-xl" />
                {trackString("cod", locale)}
              </li>
              <li>
                <MaterialIcon name="local_shipping" className="text-xl" />
                {trackString("everywhere", locale)}
              </li>
            </ul>
          )}
          {(wa || phone) && (
            <div className="tk-foot-reach">
              {wa && (
                <a href={`https://wa.me/${whatsappDigits(wa)}`} target="_blank" rel="noopener noreferrer" data-solid="">
                  <WhatsAppIcon className="h-5 w-5" shadow={false} />
                  {trackString("whatsapp", locale)}
                </a>
              )}
              {phone && (
                <a href={`tel:+${whatsappDigits(phone)}`}>
                  <MaterialIcon name="call" className="text-xl" />
                  {trackString("call", locale)}
                  <bdi className="tabular-nums">{formatIraqiPhoneDisplay(phone)}</bdi>
                </a>
              )}
            </div>
          )}
        </div>
        {columns.map((col) => {
          const heading = resolveI18n(col.heading_i18n, locale);
          return (
            <nav key={`${heading}-${col.links[0].href}`} aria-label={heading} className="tk-foot-cell">
              <p className="tk-foot-head">{heading}</p>
              <ul>
                {col.links.map((l) => (
                  <li key={`${l.href}-${resolveI18n(l.label_i18n, "en")}`}>
                    <StoreLink href={l.href}>{resolveI18n(l.label_i18n, locale)}</StoreLink>
                  </li>
                ))}
              </ul>
            </nav>
          );
        })}
      </div>
      {(address || socials.length > 0 || newsletter?.enabled) && (
        <div className="tk-foot-extra">
          {address && (
            <div>
              <p className="tk-foot-head">{trackString("address", locale)}</p>
              <p>{address}</p>
              <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`} target="_blank" rel="noopener noreferrer" className="tk-foot-map">
                {trackString("map", locale)}
                <MaterialIcon name="open_in_new" className="text-base" />
              </a>
            </div>
          )}
          {socials.length > 0 && (
            <div>
              <p className="tk-foot-head">{trackString("follow", locale)}</p>
              <div className="tk-foot-social">
                {socials.map(({ key, label, path }) => (
                  <a key={key} href={props.social_links?.[key]} target="_blank" rel="noopener noreferrer" aria-label={label}>
                    <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true">
                      <path d={path} />
                    </svg>
                  </a>
                ))}
              </div>
            </div>
          )}
          {newsletter?.enabled && (
            <InfoPanelNewsletterForm
              locale={locale}
              copy={newsletter.copy_i18n ? resolveI18n(newsletter.copy_i18n, locale) : null}
              placeholder={newsletter.placeholder_i18n ? resolveI18n(newsletter.placeholder_i18n, locale) : chromeString("newsletter_placeholder", locale)}
              buttonLabel={newsletter.button_i18n ? resolveI18n(newsletter.button_i18n, locale) : chromeString("newsletter_button", locale)}
              tenantId={ctx.tenant.id}
            />
          )}
        </div>
      )}
      <div className="tk-foot-name">
        {logo && <Image src={logo} alt="" width={72} height={72} sizes="72px" unoptimized={!isOptimizableImageHost(logo)} className="h-[72px] w-[72px] object-cover" />}
        <p translate="no" style={{ "--len": Math.min(18, Math.max(4, [...wordmark].length)) } as CSSProperties}>
          {wordmark}
        </p>
      </div>
      <div className="tk-foot-legal">
        {props.legal?.company_name && (
          <span>
            {chromeString("company_legal_name_label", locale)} <bdi>{props.legal.company_name}</bdi>
          </span>
        )}
        {props.legal?.business_license && (
          <span>
            {chromeString("business_license_label", locale)} <bdi>{props.legal.business_license}</bdi>
          </span>
        )}
        <span>{rights}</span>
      </div>
    </footer>
  );
}
