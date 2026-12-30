"use client";

// What every t3 header and footer knows: the shop's name and logo, the live
// cart count, the menu sheet, and the facts a footer prints. Each look
// draws them its own way.

import Image from "next/image";
import { useCallback, useEffect, useId, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from "react";
import { formatIraqiPhoneDisplay, resolveI18n } from "@scheniders/shared";
import type { LocaleCode } from "@scheniders/shared";
import type { LookFooterProps, LookHeaderProps } from "../types";
import { MenuDrawer } from "../../site_header.drawer";
import { useMenuSheet } from "../../site_header.menu";
import { InfoPanelNewsletterForm, SOCIAL_PLATFORMS, addressLinesFor } from "../../site_footer.parts";
import { useCartBump } from "../../helpers/cart-bump";
import { useCart, useCartHydrated } from "../../helpers/cart-store";
import { chromeString } from "../../helpers/chrome-strings";
import { isOptimizableImageHost } from "../../helpers/image";
import { readEnabledLocales } from "../../helpers/locale-switch";
import { MaterialIcon, WhatsAppIcon } from "../../helpers/primitives";
import { readsRtl, WHOLE_WORDS_LINE } from "../../helpers/reading";
import { StoreLink } from "../../helpers/store-context";
import { cn, PRESSABLE } from "../../helpers/utils";
import { resolveTenantPhone, resolveTenantWhatsapp, whatsappDigits } from "../../helpers/whatsapp";

export const waLink = (number: string | null, text?: string): string | null => {
  const digits = number ? whatsappDigits(number) : "";
  if (!digits) return null;
  return `https://wa.me/${digits}${text ? `?text=${encodeURIComponent(text)}` : ""}`;
};

export function useLookHeader({ props, ctx, categories, overHero }: LookHeaderProps) {
  const locale = ctx.runtime.locale;
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  const sheetId = useId();
  const sheetRef = useRef<HTMLDivElement | null>(null);
  const toggleRef = useRef<HTMLButtonElement | null>(null);
  useMenuSheet({ open, onClose: close, sheetRef, toggleRef });
  const wordmark = (props.wordmark_i18n && resolveI18n(props.wordmark_i18n, locale)) || ctx.tenant.business_name;
  const navLinks = props.nav_links.map((l) => ({ href: l.href, label: resolveI18n(l.label_i18n, locale) }));
  return {
    locale,
    rtl: readsRtl(locale),
    isHome: ctx.runtime.page_id === "home",
    overHero,
    wordmark,
    logo: props.logo_image_url || ctx.tenant.branding?.logo_url || null,
    navLinks,
    open,
    close,
    toggle: () => setOpen((o) => !o),
    toggleRef,
    sheetId,
    drawer: (
      <MenuDrawer
        id={sheetId}
        open={open}
        onClose={close}
        sheetRef={sheetRef}
        locale={locale}
        categories={categories}
        navLinks={navLinks}
        enabledLocales={readEnabledLocales(ctx.tenant)}
        whatsappHref={waLink(resolveTenantWhatsapp(ctx.tenant))}
        showSearch={props.show_search}
      />
    ),
  };
}

export type LookHeaderState = ReturnType<typeof useLookHeader>;

export function MenuButton({ h, className }: { h: LookHeaderState; className?: string }) {
  return (
    <button
      ref={h.toggleRef as RefObject<HTMLButtonElement>}
      type="button"
      onClick={h.toggle}
      aria-label={chromeString(h.open ? "close" : "menu", h.locale)}
      aria-expanded={h.open}
      aria-controls={h.sheetId}
      className={cn("flex h-11 w-11 shrink-0 items-center justify-center", className)}
    >
      {/* Two bars that cross into an X. */}
      <span aria-hidden="true" className="relative block h-3 w-6">
        <span className={cn("absolute inset-x-0 top-0 h-0.5 bg-current transition-transform duration-bk-base motion-reduce:transition-none", h.open && "translate-y-[5px] rotate-45")} />
        <span className={cn("absolute inset-x-0 bottom-0 h-0.5 bg-current transition-transform duration-bk-base motion-reduce:transition-none", h.open && "-translate-y-[5px] -rotate-45")} />
      </span>
    </button>
  );
}

export function useCartCount(): number {
  const hydrated = useCartHydrated();
  const count = useCart((s) => s.getItemCount());
  return hydrated ? count : 0;
}

export function CartButton({
  locale,
  className,
  badgeClassName,
}: {
  locale: LocaleCode;
  className?: string;
  badgeClassName?: string;
}) {
  const count = useCartCount();
  const bumped = useCartBump();
  return (
    <StoreLink
      href="/cart"
      data-header-cart=""
      aria-label={`${chromeString("cart", locale)} (${count})`}
      className={cn("relative flex h-11 w-11 shrink-0 items-center justify-center", className)}
    >
      <MaterialIcon name="shopping_bag" className="text-2xl" />
      {count > 0 && (
        <span
          data-cart-count=""
          className={cn(
            "absolute right-0 top-0 flex h-5 min-w-5 items-center justify-center rounded-full bg-bk-primary px-1 text-xs font-bold tabular-nums text-bk-on-primary transition-transform duration-bk-fast motion-reduce:transition-none",
            bumped && "scale-125",
            badgeClassName,
          )}
        >
          {count}
        </span>
      )}
    </StoreLink>
  );
}

export function SearchButton({ locale, className }: { locale: LocaleCode; className?: string }) {
  return (
    <StoreLink
      href="/search"
      aria-label={chromeString("search", locale)}
      className={cn("flex h-11 w-11 shrink-0 items-center justify-center", className)}
    >
      <MaterialIcon name="search" className="text-2xl" />
    </StoreLink>
  );
}

/** The shop's logo when it has one, beside its name. */
export function Wordmark({
  h,
  className,
  style,
  logoClassName,
  nameClassName = WHOLE_WORDS_LINE,
}: {
  h: LookHeaderState;
  className?: string;
  style?: CSSProperties;
  logoClassName?: string;
  nameClassName?: string;
}) {
  return (
    <StoreLink
      href="/"
      onClick={h.close}
      style={style}
      className={cn("flex min-h-11 min-w-0 items-center gap-2 font-bk-display", h.rtl && "flex-row-reverse", className)}
    >
      {h.logo && (
        <Image
          src={h.logo}
          alt=""
          width={36}
          height={36}
          sizes="36px"
          unoptimized={!isOptimizableImageHost(h.logo)}
          className={cn("h-9 w-9 shrink-0 rounded-full object-cover", logoClassName)}
        />
      )}
      {/* In its own direction, so that a name too long for the bar loses its end, not its start. */}
      <span translate="no" dir="auto" className={nameClassName}>
        {h.wordmark}
      </span>
    </StoreLink>
  );
}

/** The nav links in a row on a wide screen; the drawer has them on a phone. */
export function NavRow({ h, className, linkClassName }: { h: LookHeaderState; className?: string; linkClassName?: string }) {
  if (h.navLinks.length === 0) return null;
  return (
    <nav aria-label={chromeString("menu", h.locale)} className={cn("hidden items-center gap-1 lg:flex", h.rtl && "flex-row-reverse", className)}>
      {h.navLinks.map((l) => (
        <StoreLink key={`${l.href}-${l.label}`} href={l.href} className={cn("flex min-h-11 items-center px-3 text-sm font-semibold", linkClassName)}>
          {l.label}
        </StoreLink>
      ))}
    </nav>
  );
}

/** Every fact a footer may print; a missing one is null or empty. */
export function useFooterFacts({ props, ctx }: LookFooterProps) {
  const locale = ctx.runtime.locale;
  const wa = resolveTenantWhatsapp(ctx.tenant);
  const phone = resolveTenantPhone(ctx.tenant, props.contact?.phone);
  return {
    locale,
    rtl: readsRtl(locale),
    wordmark: (props.wordmark_i18n && resolveI18n(props.wordmark_i18n, locale)) || ctx.tenant.business_name,
    tagline: props.tagline_i18n ? resolveI18n(props.tagline_i18n, locale) : "",
    links: props.columns.flatMap((c) => c.links).map((l) => ({ href: l.href, label: resolveI18n(l.label_i18n, locale) })),
    address: addressLinesFor(props.contact?.address_i18n, locale)[0] ?? null,
    waHref: waLink(wa),
    phoneHref: phone ? `tel:+${whatsappDigits(phone)}` : null,
    phoneText: phone ? formatIraqiPhoneDisplay(phone) : null,
    socials: SOCIAL_PLATFORMS.flatMap(({ key, label, path }) => {
      const href = props.social_links?.[key]?.trim();
      return href ? [{ key, label, path, href }] : [];
    }),
    legal: [props.legal?.company_name, props.legal?.business_license].filter((x): x is string => Boolean(x?.trim())),
    rights: props.rights_i18n
      ? resolveI18n(props.rights_i18n, locale)
      : `© ${new Date().getFullYear()} \u2068${ctx.tenant.business_name}\u2069`,
    cod: props.show_cod_badge,
  };
}

export type FooterFacts = ReturnType<typeof useFooterFacts>;

export function FooterLinks({ f, className, linkClassName }: { f: FooterFacts; className?: string; linkClassName?: string }) {
  if (f.links.length === 0) return null;
  return (
    <ul className={className}>
      {f.links.map((l) => (
        <li key={`${l.href}-${l.label}`}>
          <StoreLink href={l.href} className={cn("flex min-h-11 items-center", f.rtl && "flex-row-reverse", linkClassName)}>
            {l.label}
          </StoreLink>
        </li>
      ))}
    </ul>
  );
}

export function FooterSocials({ f, className, linkClassName }: { f: FooterFacts; className?: string; linkClassName?: string }) {
  if (f.socials.length === 0) return null;
  return (
    <div className={cn("flex flex-wrap gap-2", f.rtl && "flex-row-reverse", className)}>
      {f.socials.map((s) => (
        <a
          key={s.key}
          href={s.href}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={s.label}
          className={cn("flex h-11 w-11 items-center justify-center rounded-full border border-current", linkClassName)}
        >
          <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true">
            <path d={s.path} />
          </svg>
        </a>
      ))}
    </div>
  );
}

export function FooterNewsletter({ props, ctx }: LookFooterProps) {
  const n = props.newsletter;
  const locale = ctx.runtime.locale;
  if (!n?.enabled) return null;
  return (
    <InfoPanelNewsletterForm
      locale={locale}
      copy={n.copy_i18n ? resolveI18n(n.copy_i18n, locale) : null}
      placeholder={n.placeholder_i18n ? resolveI18n(n.placeholder_i18n, locale) : chromeString("newsletter_placeholder", locale)}
      buttonLabel={n.button_i18n ? resolveI18n(n.button_i18n, locale) : chromeString("newsletter_button", locale)}
      tenantId={ctx.tenant.id}
    />
  );
}

/** Address, legal facts and the rights line, small at the very end. */
export function FooterFinePrint({ f, className }: { f: FooterFacts; className?: string }) {
  return (
    <div className={cn("flex flex-col gap-1 text-xs leading-relaxed opacity-75", f.rtl ? "text-right" : "text-left", className)}>
      {f.address && <p>{f.address}</p>}
      {f.legal.length > 0 && <p><bdi>{f.legal.join(" · ")}</bdi></p>}
      <p>{f.rights}</p>
    </div>
  );
}

/** The way out of the store, the same calm order in every look: who the
 *  shop is, how to reach it, where else to go, and the fine print. */
export function LookFooterFrame({
  p,
  className,
  nameClassName,
  buttonClassName,
  ask,
  children,
}: {
  p: LookFooterProps;
  /** The footer's ground and ink. */
  className: string;
  nameClassName: string;
  buttonClassName: string;
  /** The words on the WhatsApp button. */
  ask: string;
  /** Something of the look's own, above everything else. */
  children?: ReactNode;
}) {
  const f = useFooterFacts(p);
  const g = { ...f, rtl: false };
  return (
    <footer className={cn("overflow-hidden", className)}>
      {children}
      <div className={cn("mx-auto max-w-[80rem] px-6 pb-28 pt-14 lg:px-8 lg:pb-12 lg:pt-20", f.rtl ? "text-right [direction:rtl]" : "text-left")}>
        <div className="grid gap-10 lg:grid-cols-[1.3fr_1fr] lg:gap-16">
          <div className="flex flex-col items-start">
            <p translate="no" className={cn("font-bk-display leading-tight", nameClassName)}>{f.wordmark}</p>
            {f.tagline && <p className="mt-2 max-w-sm leading-relaxed opacity-80">{f.tagline}</p>}
            <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2">
              {f.waHref && (
                <a href={f.waHref} target="_blank" rel="noopener noreferrer" className={cn("flex min-h-12 items-center gap-2.5 rounded-[var(--look-r,999px)] px-6 font-semibold", buttonClassName, PRESSABLE)}>
                  <WhatsAppIcon className="h-5 w-5" />
                  {ask}
                </a>
              )}
              {f.phoneHref && (
                <a href={f.phoneHref} className="flex min-h-11 items-center font-medium tabular-nums">
                  <bdi>{f.phoneText}</bdi>
                </a>
              )}
            </div>
          </div>
          <div className="flex flex-col gap-6">
            <FooterLinks f={g} className="grid grid-cols-2 gap-x-8" linkClassName="opacity-85 transition-opacity hover:opacity-100" />
            <FooterSocials f={g} linkClassName="border-current/35" />
          </div>
        </div>
        <div className="[direction:ltr]">
          <FooterNewsletter {...p} />
          <FooterFinePrint f={f} className="mt-12 border-t border-current/15 pt-5" />
        </div>
      </div>
    </footer>
  );
}
