"use client";

// =====================================================================
// The Boxes footer: the front of the box
// =====================================================================
// The page's box stands on its own front: a wide paper label with the
// shop's name and the ways to reach it, set in cells like a shoe-box
// label, then the links printed on the board under it. Every cell renders
// only when the merchant filled it in.
// =====================================================================

import type { ReactNode } from "react";
import { formatIraqiPhoneDisplay, resolveI18n } from "@scheniders/shared";
import { chromeString } from "../../../helpers/chrome-strings";
import { MaterialIcon, WhatsAppIcon } from "../../../helpers/primitives";
import { readsRtl } from "../../../helpers/reading";
import { StoreLink } from "../../../helpers/store-context";
import { cn } from "../../../helpers/utils";
import { resolveTenantPhone, resolveTenantWhatsapp, whatsappDigits } from "../../../helpers/whatsapp";
import { addressLinesFor, InfoPanelNewsletterForm, SOCIAL_PLATFORMS } from "../../../site_footer.parts";
import type { LookFooterProps } from "../../types";
import { boxString } from "./strings";

function Cell({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="min-w-0 grow basis-full border-t border-bk-ink/25 py-3.5 sm:basis-0 sm:border-s sm:border-t-0 sm:px-5 sm:first:border-s-0 sm:first:ps-0">
      <p className="font-bk-body text-[13px] font-medium text-bk-ink-soft">{title}</p>
      {children}
    </div>
  );
}

const CELL_LINK =
  "inline-flex min-h-11 items-center gap-2 font-bk-display text-[20px] font-semibold leading-tight [&>bdi]:underline [&>bdi]:decoration-1 [&>bdi]:underline-offset-[6px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bk-ink";

export function BoxesFooter({ props, ctx }: LookFooterProps) {
  const locale = ctx.runtime.locale;
  const rtl = readsRtl(locale);
  const wordmark = props.wordmark_i18n ? resolveI18n(props.wordmark_i18n, locale) : ctx.tenant.business_name;
  const tagline = resolveI18n(props.tagline_i18n, locale);
  const wa = resolveTenantWhatsapp(ctx.tenant);
  const phone = resolveTenantPhone(ctx.tenant, props.contact?.phone);
  const address = addressLinesFor(props.contact?.address_i18n, locale)[0] ?? null;
  const socials = SOCIAL_PLATFORMS.flatMap((s) => {
    const href = props.social_links?.[s.key]?.trim();
    return href ? [{ ...s, href }] : [];
  });
  const legal = [
    { label: boxString("legal_name", locale), value: props.legal?.company_name },
    { label: boxString("licence", locale), value: props.legal?.business_license },
  ].filter((l) => l.value?.trim());
  const rights = resolveI18n(props.rights_i18n, locale) || `© ${new Date().getFullYear()} ${ctx.tenant.business_name}`;
  const newsletter = props.newsletter;

  return (
    <footer data-boxes-footer className="mt-bk-lg text-bk-on-primary">
      <div aria-hidden="true" className="relative z-[1] h-6 bg-[color-mix(in_srgb,var(--bk-primary)_86%,var(--bk-surface))] shadow-[0_3px_5px_rgb(0_0_0/0.35)]" />
      <div className="bg-bk-primary">
        <div className={cn("mx-auto max-w-[var(--look-room,72rem)] px-4 pb-8 pt-6 sm:pb-10 lg:pt-10", rtl && "[direction:rtl]")}>
          <div className="rounded-[3px] bg-bk-surface-alt px-5 pb-1 pt-3 text-bk-ink lg:px-8 lg:pb-2 lg:pt-4">
            <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-1 pb-3">
              <div className="min-w-0">
                <p translate="no" className="font-bk-display text-[36px] font-bold leading-[1.4] [overflow-wrap:anywhere] lg:text-[48px]">
                  {wordmark}
                </p>
                {tagline && <p className="max-w-md font-bk-body text-[15px] leading-relaxed text-bk-ink-soft">{tagline}</p>}
              </div>
              {props.show_cod_badge && (
                <p className="inline-flex items-center gap-2 font-bk-body text-[15px] font-semibold">
                  <MaterialIcon name="payments" className="text-xl" />
                  {chromeString("cash_on_delivery", locale)}
                </p>
              )}
            </div>
            {(wa || phone || address || socials.length > 0) && (
              <div className="flex flex-wrap border-t-2 border-bk-ink sm:pt-3 [&>div:first-child]:border-t-0">
                {wa && (
                  <Cell title={boxString("whatsapp", locale)}>
                    <a href={`https://wa.me/${whatsappDigits(wa)}`} target="_blank" rel="noopener noreferrer" className={CELL_LINK}>
                      <WhatsAppIcon className="h-5 w-5" shadow={false} />
                      <bdi className="tabular-nums">{formatIraqiPhoneDisplay(wa)}</bdi>
                    </a>
                  </Cell>
                )}
                {phone && (
                  <Cell title={boxString("call", locale)}>
                    <a href={`tel:+${whatsappDigits(phone)}`} className={CELL_LINK}>
                      <MaterialIcon name="call" className="text-xl" />
                      <bdi className="tabular-nums">{formatIraqiPhoneDisplay(phone)}</bdi>
                    </a>
                  </Cell>
                )}
                {address && (
                  <Cell title={boxString("address", locale)}>
                    <p className="mt-1 font-bk-body text-[15px] leading-relaxed">{address}</p>
                    <a
                      href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-11 items-center gap-1.5 font-bk-body text-sm font-semibold"
                    >
                      <MaterialIcon name="location_on" className="text-lg" />
                      <span className="underline underline-offset-4">{boxString("map", locale)}</span>
                    </a>
                  </Cell>
                )}
                {socials.length > 0 && (
                  <Cell title={boxString("follow", locale)}>
                    <div className="mt-1 flex flex-wrap gap-1.5">
                      {socials.map((s) => (
                        <a key={s.key} href={s.href} target="_blank" rel="noopener noreferrer" aria-label={s.label} className="inline-flex h-11 w-11 items-center justify-center rounded-[3px] bg-bk-primary text-bk-on-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bk-ink">
                          <svg viewBox="0 0 24 24" width="19" height="19" fill="currentColor" aria-hidden="true">
                            <path d={s.path} />
                          </svg>
                        </a>
                      ))}
                    </div>
                  </Cell>
                )}
              </div>
            )}
          </div>

          <div className="mt-8 grid grid-cols-2 gap-x-6 gap-y-7 px-1 sm:flex sm:flex-wrap sm:gap-x-16 lg:mt-10">
            {props.columns.map((col) => {
              const heading = resolveI18n(col.heading_i18n, locale);
              return (
                <nav key={heading} aria-label={heading} className={cn("min-w-0", rtl && "text-right")}>
                  <p className="font-bk-display text-[19px] font-semibold">{heading}</p>
                  <ul className="mt-1">
                    {col.links.map((l) => (
                      <li key={`${l.href}-${resolveI18n(l.label_i18n, "en")}`}>
                        <StoreLink href={l.href} className="inline-flex min-h-11 items-center font-bk-body text-[15px] underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-bk-on-primary">
                          {resolveI18n(l.label_i18n, locale)}
                        </StoreLink>
                      </li>
                    ))}
                  </ul>
                </nav>
              );
            })}
            {newsletter?.enabled && (
              <div className="col-span-2 sm:ms-auto sm:w-80 [&>div]:mt-0">
                <InfoPanelNewsletterForm
                  locale={locale}
                  copy={resolveI18n(newsletter.copy_i18n, locale) || null}
                  placeholder={resolveI18n(newsletter.placeholder_i18n, locale) || chromeString("newsletter_placeholder", locale)}
                  buttonLabel={resolveI18n(newsletter.button_i18n, locale) || chromeString("newsletter_button", locale)}
                  tenantId={ctx.tenant.id}
                />
              </div>
            )}
          </div>

          <div className="mt-8 flex flex-wrap items-baseline justify-between gap-x-8 gap-y-1 px-1 font-bk-body text-[13px] leading-relaxed opacity-85">
            <p>{rights}</p>
            {legal.map((l) => (
              <p key={l.label}>
                {l.label}: <bdi className="font-semibold">{l.value}</bdi>
              </p>
            ))}
          </div>
        </div>
      </div>
    </footer>
  );
}
