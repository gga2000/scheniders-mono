"use client";

// What every t2 header and footer shares: the shop's name, links, live cart
// count and contact facts, and the full-screen menu's behaviour. The drawing
// is each look's own.

import { useCallback, useId, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { formatIraqiPhoneDisplay, resolveI18n, type LocaleCode } from "@scheniders/shared";
import type { ClientSectionContext } from "../../_types";
import type { Props as FooterProps } from "../../site_footer";
import type { Props as HeaderProps } from "../../site_header";
import { SOCIAL_PLATFORMS, InfoPanelNewsletterForm, addressLinesFor } from "../../site_footer.parts";
import { useMenuSheet, type NavLink } from "../../site_header.menu";
import { chromeString } from "../../helpers/chrome-strings";
import { useCart, useCartHydrated } from "../../helpers/cart-store";
import { LocaleSwitch, readEnabledLocales } from "../../helpers/locale-switch";
import { StoreLink } from "../../helpers/store-context";
import { cn } from "../../helpers/utils";
import { resolveTenantPhone, resolveTenantWhatsapp, whatsappDigits } from "../../helpers/whatsapp";
import { flow, keepPhrases, t2String, TITLE_BOX, wholeWords } from "./kit";

export interface ShopBar {
  locale: LocaleCode;
  locales: LocaleCode[];
  name: string;
  logo: string | null;
  links: NavLink[];
  /** How many things are in the cart, and what its icon is called. */
  count: number;
  cartLabel: string;
  isHome: boolean;
  /** The page has moved away from its top. */
  scrolled: boolean;
  /** It did not move there under a finger: it opened further down, as on the way back. What the bar wears then does not fade in. */
  jumped: boolean;
  whatsapp: string | null;
  open: boolean;
  toggle: () => void;
  close: () => void;
  sheetId: string;
  sheetRef: RefObject<HTMLDivElement | null>;
  toggleRef: RefObject<HTMLButtonElement | null>;
}

/** A finger or a wheel moves a page by less than this at a time (px). */
const JUMP = 160;

export function useShopBar(props: HeaderProps, ctx: ClientSectionContext): ShopBar {
  const locale = ctx.runtime.locale;
  const [open, setOpen] = useState(false);
  const [{ scrolled, jumped }, setPlace] = useState({ scrolled: false, jumped: false });
  const close = useCallback(() => setOpen(false), []);
  const sheetId = useId();
  const sheetRef = useRef<HTMLDivElement | null>(null);
  const toggleRef = useRef<HTMLButtonElement | null>(null);
  useMenuSheet({ open, onClose: close, sheetRef, toggleRef });
  useLayoutEffect(() => {
    let last = -Infinity;
    const read = () => {
      const next = { scrolled: window.scrollY > 24, jumped: Math.abs(window.scrollY - last) > JUMP };
      last = window.scrollY;
      setPlace((place) => (place.scrolled === next.scrolled ? place : next));
    };
    read();
    window.addEventListener("scroll", read, { passive: true });
    return () => window.removeEventListener("scroll", read);
  }, []);
  const hydrated = useCartHydrated();
  const count = useCart((s) => s.getItemCount());
  const inCart = hydrated ? count : 0;
  const wa = resolveTenantWhatsapp(ctx.tenant);
  return {
    locale,
    locales: readEnabledLocales(ctx.tenant),
    name: resolveI18n(props.wordmark_i18n, locale).trim() || ctx.tenant.business_name,
    logo: props.logo_image_url || ctx.tenant.branding?.logo_url || null,
    links: props.nav_links.map((l) => ({ href: l.href, label: resolveI18n(l.label_i18n, locale) })),
    count: inCart,
    cartLabel: `${t2String("cart", locale)}${inCart > 0 ? ` (${inCart})` : ""}`,
    isHome: ctx.runtime.page_id === "home",
    scrolled,
    jumped,
    whatsapp: wa ? `https://wa.me/${whatsappDigits(wa)}` : null,
    open,
    toggle: () => setOpen((o) => !o),
    close,
    sheetId,
    sheetRef,
    toggleRef,
  };
}

/** The full-screen menu: the caller draws the rows. */
export function MenuPanel({ bar, className, children }: { bar: ShopBar; className?: string; children: ReactNode }) {
  if (!bar.open) return null;
  return (
    <div
      id={bar.sheetId}
      ref={bar.sheetRef}
      role="dialog"
      aria-modal="true"
      aria-label={chromeString("menu", bar.locale)}
      className={cn(
        "fixed inset-0 z-50 flex flex-col overflow-y-auto overscroll-contain motion-safe:animate-[bk-drawer-fade_180ms_ease-out_both]",
        flow(bar.locale),
        className,
      )}
    >
      {children}
      {bar.locales.length > 1 && (
        <div className="mx-4 mb-8 mt-2 shrink-0 overflow-hidden rounded-bk-pill bg-bk-surface text-bk-ink">
          <LocaleSwitch locales={bar.locales} current={bar.locale} variant="row" />
        </div>
      )}
    </div>
  );
}

export interface ShopFacts {
  locale: LocaleCode;
  name: string;
  logo: string | null;
  tagline: string;
  columns: { heading: string; links: NavLink[] }[];
  address: string | null;
  phone: { href: string; text: string } | null;
  whatsapp: string | null;
  socials: { key: string; label: string; path: string; href: string }[];
  rights: string;
  legal: string[];
  cod: boolean;
}

export function shopFacts(props: FooterProps, ctx: ClientSectionContext): ShopFacts {
  const locale = ctx.runtime.locale;
  const phone = resolveTenantPhone(ctx.tenant, props.contact?.phone);
  const wa = resolveTenantWhatsapp(ctx.tenant);
  return {
    locale,
    name: resolveI18n(props.wordmark_i18n, locale).trim() || ctx.tenant.business_name,
    logo: props.logo_image_url || ctx.tenant.branding?.logo_url || null,
    tagline: resolveI18n(props.tagline_i18n, locale).trim(),
    columns: props.columns.map((c) => ({
      heading: resolveI18n(c.heading_i18n, locale),
      links: c.links.map((l) => ({ href: l.href, label: resolveI18n(l.label_i18n, locale) })),
    })),
    address: addressLinesFor(props.contact?.address_i18n, locale)[0] ?? null,
    phone: phone ? { href: `tel:+${whatsappDigits(phone)}`, text: formatIraqiPhoneDisplay(phone) } : null,
    whatsapp: wa ? `https://wa.me/${whatsappDigits(wa)}` : null,
    socials: SOCIAL_PLATFORMS.flatMap((p) => {
      const href = props.social_links?.[p.key]?.trim();
      return href ? [{ ...p, href }] : [];
    }),
    rights: resolveI18n(props.rights_i18n, locale).trim() || `© ${new Date().getFullYear()} ${ctx.tenant.business_name}`,
    legal: [props.legal?.company_name, props.legal?.business_license].flatMap((x) => (x?.trim() ? [x.trim()] : [])),
    cod: props.show_cod_badge,
  };
}

/** The email line, when the merchant turned it on. */
/** What the shop says of itself above its buttons, in the size `--line` or less when a phrase of it needs the room. */
export function FootLine({ line, className }: { line: string; className: string }) {
  const phrases = keepPhrases(line);
  return (
    <div className={cn(TITLE_BOX, className)}>
      <p data-i18n-field="tagline_i18n" className="text-balance text-[length:var(--line)]" style={wholeWords(phrases, "var(--line)")}>
        {phrases}
      </p>
    </div>
  );
}

export function Newsletter({ props, ctx }: { props: FooterProps; ctx: ClientSectionContext }) {
  const n = props.newsletter;
  const locale = ctx.runtime.locale;
  if (!n?.enabled) return null;
  return (
    <InfoPanelNewsletterForm
      locale={locale}
      copy={resolveI18n(n.copy_i18n, locale) || null}
      placeholder={resolveI18n(n.placeholder_i18n, locale) || chromeString("newsletter_placeholder", locale)}
      buttonLabel={resolveI18n(n.button_i18n, locale) || chromeString("newsletter_button", locale)}
      tenantId={ctx.tenant.id}
    />
  );
}

/** The footer's lists of links. On a phone three of them stand side by side, so
 *  the end of a page is shorter than the screen; any other number stands two by
 *  two. What else the caller has (the shop's address) goes on under them, and
 *  beside them on a computer. */
export function FootLinks({
  facts,
  className,
  headingClassName,
  linkClassName,
  children,
}: {
  facts: ShopFacts;
  className?: string;
  headingClassName: string;
  linkClassName: string;
  children?: ReactNode;
}) {
  return (
    <div className={cn("grid grid-cols-2 gap-x-3 gap-y-5 lg:grid-cols-4 lg:gap-x-6", facts.columns.length === 3 && "max-lg:grid-cols-3", className)}>
      {facts.columns.map((c) => (
        <nav key={c.heading} aria-label={c.heading}>
          <p className={headingClassName}>{c.heading}</p>
          <ul>
            {c.links.map((l) => (
              <li key={l.href}>
                <StoreLink href={l.href} className={cn("flex min-h-11 items-center font-bk-body text-[14px] leading-[1.4] lg:text-[15px]", linkClassName)}>
                  {l.label}
                </StoreLink>
              </li>
            ))}
          </ul>
        </nav>
      ))}
      {children}
    </div>
  );
}

/** Address, social accounts and the shop's papers: only what it entered. */
export function FactLines({ facts, className, linkClassName }: { facts: ShopFacts; className?: string; linkClassName?: string }) {
  if (!facts.address && facts.socials.length === 0 && facts.legal.length === 0) return null;
  return (
    <div className={cn("max-lg:col-span-full", className)}>
      {facts.address && <p>{facts.address}</p>}
      {facts.legal.map((l) => (
        <p key={l}>
          <bdi>{l}</bdi>
        </p>
      ))}
      {facts.socials.length > 0 && (
        <p className="mt-2 flex flex-wrap gap-2">
          {facts.socials.map((s) => (
            <a key={s.key} href={s.href} target="_blank" rel="noopener noreferrer" aria-label={s.label} className={cn("grid h-11 w-11 place-items-center", linkClassName)}>
              <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true">
                <path d={s.path} />
              </svg>
            </a>
          ))}
        </p>
      )}
    </div>
  );
}

export { StoreLink };
