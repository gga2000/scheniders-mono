"use client";

// The frame of the shop in the five looks. The header: the shop's name, its
// links, the tools, and a menu as large as the screen. Where a page opens on a
// picture it lies over it with nothing behind it, and takes the page's colour
// once the shopper scrolls (shop.css.ts, no script). The footer: the name as
// large as its side allows, the ways to reach a person, and the pages people
// look for; every line shows only when the shop filled it in. One markup,
// painted by each look, which brings its stylesheets as `Style`.

import Image from "next/image";
import { Fragment, useCallback, useEffect, useId, useRef, useState, type ComponentType, type CSSProperties, type ReactNode } from "react";
import { formatIraqiPhoneDisplay, resolveI18n, type LocaleCode } from "@scheniders/shared";
import { useCartBump, useLandedCount } from "../../helpers/cart-bump";
import { chromeString } from "../../helpers/chrome-strings";
import { Fit, hangs, posterLines } from "../../helpers/fit";
import { isOptimizableImageHost } from "../../helpers/image";
import { LOCALE_LABELS, readEnabledLocales, switchLocale } from "../../helpers/locale-switch";
import { MaterialIcon, WhatsAppIcon } from "../../helpers/primitives";
import { readsRtl, wordsRunRtl } from "../../helpers/reading";
import { StoreLink } from "../../helpers/store-context";
import { cn } from "../../helpers/utils";
import { useVoice } from "../../helpers/voice";
import { resolveTenantPhone, resolveTenantWhatsapp, whatsappDigits } from "../../helpers/whatsapp";
import { InfoPanelNewsletterForm, SOCIAL_PLATFORMS, addressLinesFor } from "../../site_footer.parts";
import { useMenuSheet, type NavLink } from "../../site_header.menu";
import type { LookFooterProps, LookHeaderProps } from "../types";
import { LookMenu } from "./menu.client";
import { kitWord } from "./words";

interface Dress {
  /** The look's stylesheets, its own pieces and the shop around them. */
  Style: ComponentType;
  /** The shop speaks to women. */
  her?: boolean;
}

/** The shop's name in the bar: a long one stands in two lines. */
const barRows = (name: string): string[] => posterLines(name, name.length > 14 ? Math.ceil(name.length / 2) : name.length, 2);

/** How wide a line runs, in letters: capitals take more room. */
const reach = (line: string): number => line.length + (line.match(/[A-Z]/g)?.length ?? 0) * 0.3;

/** Each language by the word its readers look for, short enough to sit
 *  between two icons. */
const SHORT: Record<LocaleCode, string> = { ar: "عربي", en: "EN", ku: "کوردی" };

export function ShopHeader({ props, ctx, categories, Style, her }: LookHeaderProps & Dress) {
  const locale = ctx.runtime.locale;
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  const sheetId = useId();
  const sheetRef = useRef<HTMLDivElement | null>(null);
  const toggleRef = useRef<HTMLButtonElement | null>(null);
  useMenuSheet({ open, onClose: close, sheetRef, toggleRef });

  // The bag loads from the browser after mount: no count before that.
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const inBag = useLandedCount();
  const count = mounted ? inBag : 0;
  const bump = useCartBump();

  const name = resolveI18n(props.wordmark_i18n, locale) || ctx.tenant.business_name;
  const rows = barRows(name);
  const logo = props.logo_image_url || ctx.tenant.branding?.logo_url;
  const nav: NavLink[] = props.nav_links.map((l) => ({ href: l.href, label: resolveI18n(l.label_i18n, locale) }));
  const locales = readEnabledLocales(ctx.tenant);
  const hasMenu = nav.length + categories.length > 0 || locales.length > 1;

  return (
    <header data-open={open || undefined} className={cn("t1-head", readsRtl(locale) && "[direction:rtl]")}>
      <Style />
      <div className="t1-head-row">
        <div className="t1-head-lead">
          <StoreLink href="/" onClick={close} aria-label={name} className="t1-head-word font-bk-display">
            {logo && (
              <Image src={logo} alt="" width={40} height={40} sizes="40px" unoptimized={!isOptimizableImageHost(logo)} className="size-10 shrink-0 object-contain" />
            )}
            <span translate="no" data-rows={rows.length} style={{ "--reach": Math.max(3, ...rows.map(reach)) } as CSSProperties}>
              {rows.map((row, i) => (
                <Fragment key={i}>
                  {i > 0 && " "}
                  <span>{row}</span>
                </Fragment>
              ))}
            </span>
          </StoreLink>
          <nav className="t1-head-nav font-bk-body">
            {nav
              .filter((l) => l.href !== "/")
              .map((l) => (
                <StoreLink key={`${l.href}-${l.label}`} href={l.href}>
                  {l.label}
                </StoreLink>
              ))}
          </nav>
        </div>
        <div className="t1-head-tools font-bk-body">
          {locales.length > 1 && (
            // A language that finds no room beside the shop's name is in the menu.
            <span className="t1-head-langs">
              {locales
                .filter((l) => l !== locale)
                .map((l) => (
                  <button key={l} type="button" lang={l} aria-label={LOCALE_LABELS[l]} onClick={() => switchLocale(l)} className="t1-head-ic t1-head-lang">
                    {SHORT[l]}
                  </button>
                ))}
            </span>
          )}
          {props.show_search && (
            <StoreLink href="/search" aria-label={chromeString("search", locale)} className="t1-head-ic">
              <MaterialIcon name="search" className="text-[26px]" />
            </StoreLink>
          )}
          {props.show_cart && (
            <StoreLink href="/cart" aria-label={`${chromeString("cart", locale)} (${count})`} className="t1-head-ic">
              <MaterialIcon name="shopping_bag" className="text-[26px]" />
              {count > 0 && (
                <span data-bump={bump} className="t1-head-count font-bk-body tabular-nums">
                  {count}
                </span>
              )}
            </StoreLink>
          )}
          {hasMenu && (
            <button
              ref={toggleRef}
              type="button"
              onClick={() => setOpen((o) => !o)}
              aria-label={chromeString(open ? "close" : "menu", locale)}
              aria-expanded={open}
              aria-controls={sheetId}
              className="t1-head-ic"
            >
              <MaterialIcon name={open ? "close" : "menu"} className="text-[30px]" />
            </button>
          )}
        </div>
      </div>
      {open && (
        <LookMenu
          id={sheetId}
          onClose={close}
          sheetRef={sheetRef}
          departments={categories}
          links={nav}
          locale={locale}
          locales={locales}
          whatsapp={resolveTenantWhatsapp(ctx.tenant)}
          her={her}
        />
      )}
    </header>
  );
}

/** The shop's name at the end of the page: poster lines of about nine
 *  letters, in one line when the second would be a short leftover. */
function endLines(name: string): string[] {
  const lines = posterLines(name, 9, 2);
  const long = lines.map((l) => l.length);
  return Math.min(...long) < Math.max(...long) * 0.45 ? [name.trim()] : lines;
}

interface Ending extends Dress {
  /** What the shop's name ends on, in the look's own material. */
  stop?: ReactNode;
}

export function ShopFooter({ props, ctx, Style, her, stop }: LookFooterProps & Ending) {
  const locale = ctx.runtime.locale;
  const voice = useVoice();
  const name = resolveI18n(props.wordmark_i18n, locale) || ctx.tenant.business_name;
  const lines = endLines(name);
  const tagline = resolveI18n(props.tagline_i18n, locale);
  const phone = resolveTenantPhone(ctx.tenant, props.contact?.phone);
  const whatsapp = resolveTenantWhatsapp(ctx.tenant);
  const address = addressLinesFor(props.contact?.address_i18n, locale)[0];
  const socials = SOCIAL_PLATFORMS.filter(({ key }) => props.social_links?.[key]?.trim());
  const columns = props.columns.filter((c) => c.links.length > 0);
  const rights = resolveI18n(props.rights_i18n, locale) || `© ${new Date().getFullYear()} ${name}`;
  const news = props.newsletter;

  return (
    <footer data-footer-layout={props.look_id} className={cn("t1-foot font-bk-body", readsRtl(locale) && "[direction:rtl]")}>
      <Style />
      <div className="t1-foot-main">
        <div className="t1-foot-id">
          <p translate="no" lang={!readsRtl(locale) && wordsRunRtl(name, locale) ? "ar" : undefined} data-hangs={hangs(lines.at(-1) ?? "") || undefined} className="t1-foot-word font-bk-display">
            {lines.map((line, i) => (
              <Fit key={line} text={line}>
                {i === lines.length - 1 && stop}
              </Fit>
            ))}
          </p>
          <div className="t1-foot-reach">
            {tagline && (
              <p data-i18n-field="tagline_i18n" className="t1-foot-tagline">
                {tagline}
              </p>
            )}
            {whatsapp && (
              <a href={`https://wa.me/${whatsappDigits(whatsapp)}`} target="_blank" rel="noopener noreferrer">
                <WhatsAppIcon className="size-6" shadow={false} />
                {kitWord("message_us", locale, undefined, her)}
              </a>
            )}
            {phone && (
              <a href={`tel:+${whatsappDigits(phone)}`} aria-label={kitWord("call", locale, undefined, her)}>
                <MaterialIcon name="call" className="text-2xl" />
                <bdi dir="ltr" className="tabular-nums">
                  {formatIraqiPhoneDisplay(phone)}
                </bdi>
              </a>
            )}
            {address && (
              <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`} target="_blank" rel="noopener noreferrer" className="t1-foot-address">
                <MaterialIcon name="location_on" className="text-2xl" />
                {address}
              </a>
            )}
            {socials.length > 0 && (
              <p className="t1-foot-social">
                {socials.map(({ key, label }) => (
                  <a key={key} href={props.social_links?.[key]} target="_blank" rel="noopener noreferrer">
                    {label}
                  </a>
                ))}
              </p>
            )}
          </div>
        </div>
        {columns.length > 0 && (
          <div className="t1-foot-cols">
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
        <div className="t1-foot-news">
          <InfoPanelNewsletterForm
            locale={locale}
            copy={news.copy_i18n ? resolveI18n(news.copy_i18n, locale) : null}
            placeholder={resolveI18n(news.placeholder_i18n, locale) || voice(chromeString("newsletter_placeholder", locale))}
            buttonLabel={resolveI18n(news.button_i18n, locale) || voice(chromeString("newsletter_button", locale))}
            tenantId={ctx.tenant.id}
          />
        </div>
      )}
      <div className="t1-foot-end">
        {props.show_cod_badge && <span>{kitWord("cod", locale)}</span>}
        {props.legal?.company_name && <bdi>{props.legal.company_name}</bdi>}
        {props.legal?.business_license && (
          <span>
            {kitWord("licence", locale)}: <bdi>{props.legal.business_license}</bdi>
          </span>
        )}
        <span>{rights}</span>
      </div>
    </footer>
  );
}
