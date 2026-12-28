"use client";

// The outfit look's header: the shop's name in large light type on the
// same field as the page, so the first strip starts right under it. The
// menu is a full burgundy page of big words.

import Image from "next/image";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { resolveI18n } from "@scheniders/shared";
import { useCartBump } from "../../../helpers/cart-bump";
import { useCart } from "../../../helpers/cart-store";
import { chromeString } from "../../../helpers/chrome-strings";
import { isOptimizableImageHost } from "../../../helpers/image";
import { LocaleSwitch, readEnabledLocales } from "../../../helpers/locale-switch";
import { MaterialIcon } from "../../../helpers/primitives";
import { readsRtl, WHOLE_WORDS_LINE } from "../../../helpers/reading";
import { StoreLink } from "../../../helpers/store-context";
import { cn } from "../../../helpers/utils";
import { MobileMenuSheet, useMenuSheet, type NavLink } from "../../../site_header.menu";
import type { LookHeaderProps } from "../../types";
import { OutfitStyle } from "./skin";

export function OutfitHeader({ props, ctx, categories }: LookHeaderProps) {
  const locale = ctx.runtime.locale;
  const rtl = readsRtl(locale);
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
  const departments: NavLink[] = categories.map((c) => ({ href: c.href, label: c.label }));
  const locales = readEnabledLocales(ctx.tenant);
  const hasSheet = nav.length + departments.length > 0 || locales.length > 1;

  return (
    <header className={cn("t1o-header relative z-40 w-full", rtl && "[direction:rtl]")}>
      <OutfitStyle />
      <div className="t1o-header-row">
        <StoreLink href="/" onClick={close} aria-label={name} className="t1o-word font-bk-display">
          {logo && (
            <Image src={logo} alt="" width={40} height={40} sizes="40px" unoptimized={!isOptimizableImageHost(logo)} className="size-10 shrink-0 object-contain" />
          )}
          <span translate="no" className={WHOLE_WORDS_LINE}>{name}</span>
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
        <div className="flex shrink-0 items-center">
          <LocaleSwitch locales={locales} current={locale} variant="pill" className="me-2 hidden lg:flex" />
          {props.show_search && (
            <StoreLink href="/search" aria-label={chromeString("search", locale)} className="t1o-ic">
              <MaterialIcon name="search" className="text-2xl" />
            </StoreLink>
          )}
          {props.show_cart && (
            <StoreLink href="/cart" aria-label={`${chromeString("cart", locale)} (${count})`} className="t1o-ic">
              <MaterialIcon name="shopping_bag" className="text-2xl" />
              {count > 0 && (
                <span data-bump={bump} className="t1o-count font-bk-body tabular-nums">
                  {count}
                </span>
              )}
            </StoreLink>
          )}
          {hasSheet && (
            <button
              ref={toggleRef}
              type="button"
              onClick={() => setOpen((o) => !o)}
              aria-label={chromeString(open ? "close" : "menu", locale)}
              aria-expanded={open}
              aria-controls={sheetId}
              className="t1o-ic t1o-toggle"
            >
              <MaterialIcon name={open ? "close" : "menu"} className="text-[28px]" />
            </button>
          )}
        </div>
      </div>
      {hasSheet && (
        <MobileMenuSheet
          id={sheetId}
          open={open}
          onClose={close}
          sheetRef={sheetRef}
          links={[...departments, ...nav]}
          linkClassName="font-bk-display"
          locale={locale}
          enabledLocales={locales}
          allWidths
          className="t1o-menu"
        />
      )}
    </header>
  );
}
