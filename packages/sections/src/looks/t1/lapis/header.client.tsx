"use client";

import Image from "next/image";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { resolveI18n } from "@scheniders/shared";
import { useCart } from "../../../helpers/cart-store";
import { chromeString } from "../../../helpers/chrome-strings";
import { formatPieces } from "../../../helpers/format";
import { isOptimizableImageHost } from "../../../helpers/image";
import { LocaleSwitch, readEnabledLocales } from "../../../helpers/locale-switch";
import { MaterialIcon, WhatsAppOutlineIcon } from "../../../helpers/primitives";
import { readsRtl, WHOLE_WORDS_LINE } from "../../../helpers/reading";
import { StoreLink, useStoreBase } from "../../../helpers/store-context";
import { cn, PRESSABLE } from "../../../helpers/utils";
import { resolveTenantWhatsapp, whatsappDigits } from "../../../helpers/whatsapp";
import { useMenuSheet } from "../../../site_header.menu";
import type { LookHeaderProps } from "../../types";
import { SKIN_CSS } from "./skin";
import { lapisString } from "./strings";

// Round = a single thing under one finger (icon buttons, the loupe); every
// other form keeps the small square corner.
const ICON = cn("relative inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-bk-ink", PRESSABLE);

export function LapisHeader({ props, ctx, categories }: LookHeaderProps) {
  const locale = ctx.runtime.locale;
  const rtl = readsRtl(locale);
  const base = useStoreBase();
  const [open, setOpen] = useState(false);
  // Where the sheet starts: a notice bar above the header pushes it down
  // until the page is scrolled.
  const headerRef = useRef<HTMLElement | null>(null);
  const [sheetTop, setSheetTop] = useState(0);
  const toggle = () => {
    setSheetTop(headerRef.current?.getBoundingClientRect().bottom ?? 0);
    setOpen((o) => !o);
  };
  const close = useCallback(() => setOpen(false), []);
  const sheetId = useId();
  const sheetRef = useRef<HTMLDivElement | null>(null);
  const toggleRef = useRef<HTMLButtonElement | null>(null);
  useMenuSheet({ open, onClose: close, sheetRef, toggleRef });

  // The cart lives in the browser: the count shows once mounted, so the
  // server's markup and the first client render agree.
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const items = useCart((s) => s.getItemCount());
  const count = mounted ? items : 0;

  const name = (props.wordmark_i18n && resolveI18n(props.wordmark_i18n, locale)) || ctx.tenant.business_name;
  const logo = props.logo_image_url || ctx.tenant.branding?.logo_url || null;
  const links = props.nav_links.map((l) => ({ href: l.href, label: resolveI18n(l.label_i18n, locale) }));
  const locales = readEnabledLocales(ctx.tenant);
  const whatsapp = resolveTenantWhatsapp(ctx.tenant);

  return (
    <header ref={headerRef} data-reads={rtl ? "rtl" : "ltr"} className={cn("lz-header z-40 w-full bg-bk-surface pt-[env(safe-area-inset-top,0px)] text-bk-ink", props.sticky && "sticky top-0", rtl && "[direction:rtl]")}>
      <style href="bk-t1_lapis" precedence="bk-sections">
        {SKIN_CSS}
      </style>
      <div className="mx-auto grid h-16 max-w-[calc(var(--look-room,72rem)+4rem)] grid-cols-[1fr_auto_1fr] items-center gap-2 px-2.5 md:h-[4.75rem] md:px-8">
        <div className="flex items-center gap-1">
          <button
            ref={toggleRef}
            type="button"
            onClick={toggle}
            aria-label={chromeString(open ? "close" : "menu", locale)}
            aria-expanded={open}
            aria-controls={sheetId}
            className={cn(ICON, "lg:hidden")}
          >
            <MaterialIcon name={open ? "close" : "menu"} className="text-[1.625rem]" />
          </button>
          <nav className="hidden items-center gap-8 lg:flex">
            {links.map((l) => (
              <StoreLink key={`${l.href}-${l.label}`} href={l.href} className="lz-nav-link inline-flex min-h-11 items-center whitespace-nowrap font-bk-body text-[0.9375rem] font-medium">
                {l.label}
              </StoreLink>
            ))}
          </nav>
        </div>

        <StoreLink href="/" onClick={close} aria-label={name} className="flex min-h-11 min-w-0 max-w-[52vw] items-center justify-center gap-2.5">
          {logo && (
            <Image src={logo} alt="" width={36} height={36} sizes="36px" unoptimized={!isOptimizableImageHost(logo)} className="h-9 w-9 shrink-0 rounded-bk-input object-cover" />
          )}
          <span translate="no" className={cn(WHOLE_WORDS_LINE, "lz-title text-center text-[1.5rem] font-medium leading-[1.5] md:text-[1.75rem]")}>
            {name}
          </span>
        </StoreLink>

        <div className="flex items-center justify-end">
          {locales.length > 1 && <LocaleSwitch locales={locales} current={locale} variant="pill" className="lz-locale me-3 hidden lg:flex" />}
          {props.show_search && (
            <StoreLink href="/search" aria-label={chromeString("search", locale)} className={ICON}>
              <MaterialIcon name="search" className="text-[1.5rem]" />
            </StoreLink>
          )}
          {props.show_cart && (
            <StoreLink href="/cart" aria-label={`${chromeString("cart", locale)} (${count})`} data-header-cart={count} className={ICON}>
              <MaterialIcon name="shopping_bag" className="text-[1.5rem]" />
              {count > 0 && (
                <span key={count} className="lz-count absolute end-0 top-0.5 inline-flex h-[1.125rem] min-w-[1.125rem] items-center justify-center rounded-full bg-bk-primary px-1 font-bk-body text-[0.6875rem] font-bold leading-none tabular-nums text-bk-on-primary">
                  {count}
                </span>
              )}
            </StoreLink>
          )}
        </div>
      </div>

      {open && (
        <div
          id={sheetId}
          ref={sheetRef}
          role="dialog"
          aria-modal="true"
          aria-label={chromeString("menu", locale)}
          style={{ top: sheetTop }}
          className="lz-drawer fixed inset-x-0 bottom-0 overflow-y-auto overscroll-contain bg-bk-surface lg:hidden"
        >
          <div className="mx-auto flex min-h-full max-w-xl flex-col gap-8 px-5 pb-[max(1.5rem,env(safe-area-inset-bottom,0px))] pt-4">
            {props.show_search && (
              <form action={`${base}/search`} method="get" role="search" className="relative">
                <MaterialIcon name="search" className="pointer-events-none absolute start-3.5 top-1/2 -translate-y-1/2 text-[1.375rem] text-bk-ink-soft" />
                <input
                  type="search"
                  name="q"
                  enterKeyHint="search"
                  placeholder={lapisString("find", locale)}
                  aria-label={lapisString("find", locale)}
                  className="lz-field h-[3.25rem] w-full pe-4 ps-12 font-bk-body text-base text-bk-ink"
                />
              </form>
            )}

            <ul>
              {links.map((l) => (
                <li key={`${l.href}-${l.label}`}>
                  <StoreLink href={l.href} onClick={close} className="flex min-h-14 items-center lz-title text-[1.75rem] font-medium leading-snug">
                    {l.label}
                  </StoreLink>
                </li>
              ))}
            </ul>

            {categories.length > 0 && (
              <nav aria-label={lapisString("pieces", locale)}>
                <ul className="lz-kinds grid grid-cols-2 gap-x-3 gap-y-5">
                  {categories.map((c) => (
                    <li key={c.id}>
                      <StoreLink href={c.href} onClick={close} className="block">
                        <span className="lz-well block aspect-[3/2]">
                          {c.image && (
                            <Image src={c.image} alt="" fill sizes="(max-width: 767px) 45vw, 17rem" unoptimized={!isOptimizableImageHost(c.image)} className="object-cover" />
                          )}
                        </span>
                        <span className="mt-2 block truncate font-bk-body text-base font-medium">{c.label}</span>
                        <span className="block font-bk-body text-[0.8125rem] tabular-nums text-bk-ink-soft">{formatPieces(c.count, locale)}</span>
                      </StoreLink>
                    </li>
                  ))}
                </ul>
              </nav>
            )}

            <div className="mt-auto flex flex-col gap-3">
              {whatsapp && (
                <a
                  href={`https://wa.me/${whatsappDigits(whatsapp)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={cn("flex min-h-[3.25rem] items-center justify-center gap-2.5 rounded-bk-input bg-bk-primary font-bk-body text-base font-semibold text-bk-on-primary", PRESSABLE)}
                >
                  <WhatsAppOutlineIcon className="h-5 w-5" />
                  {lapisString("whatsapp", locale)}
                </a>
              )}
              {locales.length > 1 && <LocaleSwitch locales={locales} current={locale} variant="row" className="lz-locale" />}
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
