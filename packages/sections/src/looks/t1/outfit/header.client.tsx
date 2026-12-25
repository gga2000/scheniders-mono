"use client";

// The outfit look's header: the shop's name in heavy type. On a page that
// opens on the builder it lies over the studio with nothing behind it and
// takes the page's colour once the shopper scrolls (skin.tsx, no script).
// The menu is a full burgundy page of big words.

import Image from "next/image";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { resolveI18n, type LocaleCode } from "@scheniders/shared";
import { useCartBump } from "../../../helpers/cart-bump";
import { useCart } from "../../../helpers/cart-store";
import { chromeString } from "../../../helpers/chrome-strings";
import { isOptimizableImageHost } from "../../../helpers/image";
import { LOCALE_LABELS, readEnabledLocales, switchLocale } from "../../../helpers/locale-switch";
import { MaterialIcon } from "../../../helpers/primitives";
import { readsRtl } from "../../../helpers/reading";
import { StoreLink } from "../../../helpers/store-context";
import { cn } from "../../../helpers/utils";
import { resolveTenantWhatsapp } from "../../../helpers/whatsapp";
import { useMenuSheet, type NavLink } from "../../../site_header.menu";
import type { LookHeaderProps } from "../../types";
import { LookMenu } from "../menu.client";
import { OutfitShopStyle } from "./skin";
import { outfitString } from "./strings";

/** Each language by the word its readers look for, short enough to sit
 *  between two icons. */
const SHORT: Record<LocaleCode, string> = { ar: "عربي", en: "EN", ku: "کوردی" };

export function OutfitHeader({ props, ctx, categories }: LookHeaderProps) {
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
  const inBag = useCart((s) => s.getItemCount());
  const count = mounted ? inBag : 0;
  const bump = useCartBump();

  const name = resolveI18n(props.wordmark_i18n, locale) || ctx.tenant.business_name;
  const logo = props.logo_image_url || ctx.tenant.branding?.logo_url;
  const nav: NavLink[] = props.nav_links.map((l) => ({ href: l.href, label: resolveI18n(l.label_i18n, locale) }));
  const locales = readEnabledLocales(ctx.tenant);
  const hasMenu = nav.length + categories.length > 0 || locales.length > 1;

  return (
    <header data-open={open || undefined} className={cn("t1o-header", readsRtl(locale) && "[direction:rtl]")}>
      <OutfitShopStyle />
      <div className="t1o-header-row">
        <div className="t1o-header-lead">
          <StoreLink href="/" onClick={close} aria-label={name} className="t1o-word font-bk-display">
            {logo && (
              <Image src={logo} alt="" width={40} height={40} sizes="40px" unoptimized={!isOptimizableImageHost(logo)} className="size-10 shrink-0 object-contain" />
            )}
            <span translate="no">{name}</span>
          </StoreLink>
          <nav className="t1o-nav font-bk-body">
            {nav
              .filter((l) => l.href !== "/")
              .map((l) => (
                <StoreLink key={`${l.href}-${l.label}`} href={l.href}>
                  {l.label}
                </StoreLink>
              ))}
          </nav>
        </div>
        <div className="t1o-tools font-bk-body">
          {locales.length > 1 && (
            // A language that finds no room beside the shop's name is in the menu.
            <span className="t1o-langs">
              {locales
                .filter((l) => l !== locale)
                .map((l) => (
                  <button key={l} type="button" lang={l} aria-label={LOCALE_LABELS[l]} onClick={() => switchLocale(l)} className="t1o-ic t1o-lang">
                    {SHORT[l]}
                  </button>
                ))}
            </span>
          )}
          {props.show_search && (
            <StoreLink href="/search" aria-label={chromeString("search", locale)} className="t1o-ic">
              <MaterialIcon name="search" className="text-[26px]" />
            </StoreLink>
          )}
          {props.show_cart && (
            <StoreLink href="/cart" aria-label={`${chromeString("cart", locale)} (${count})`} className="t1o-ic">
              <MaterialIcon name="shopping_bag" className="text-[26px]" />
              {count > 0 && (
                <span data-bump={bump} className="t1o-count font-bk-body tabular-nums">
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
              className="t1o-ic"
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
          whatsappLabel={outfitString("whatsapp", locale)}
          className="t1o-menu"
        />
      )}
    </header>
  );
}
