"use client";

// =====================================================================
// The Boxes header: the lid of the whole page
// =====================================================================
// A flat box lid across the top, its lip along the lower edge, the shop's
// name printed on it. The page under it is the inside of the box and the
// footer is its front. Menu, language and cart behave as in site_header.
// =====================================================================

import Image from "next/image";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { resolveI18n } from "@scheniders/shared";
import { useCart } from "../../../helpers/cart-store";
import { chromeString } from "../../../helpers/chrome-strings";
import { isOptimizableImageHost } from "../../../helpers/image";
import { LocaleSwitch, readEnabledLocales } from "../../../helpers/locale-switch";
import { MaterialIcon } from "../../../helpers/primitives";
import { readsRtl, WHOLE_WORDS_LINE } from "../../../helpers/reading";
import { StoreLink } from "../../../helpers/store-context";
import { cn } from "../../../helpers/utils";
import { MobileMenuSheet, useMenuSheet } from "../../../site_header.menu";
import type { LookHeaderProps } from "../../types";
import { BOXES_SKIN_CSS } from "./skin.css";

const ICON_BTN =
  "relative inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-[3px] transition-opacity duration-bk-fast hover:opacity-75 active:opacity-60 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-bk-on-primary motion-reduce:transition-none";

export function BoxesHeader({ props, ctx, categories }: LookHeaderProps) {
  const locale = ctx.runtime.locale;
  const rtl = readsRtl(locale);
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  const sheetId = useId();
  const sheetRef = useRef<HTMLDivElement | null>(null);
  const toggleRef = useRef<HTMLButtonElement | null>(null);
  useMenuSheet({ open, onClose: close, sheetRef, toggleRef });

  // The cart lives in the browser: its count shows after mount only.
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const inCart = useCart((s) => s.getItemCount());
  const count = mounted ? inCart : 0;

  const wordmark = props.wordmark_i18n ? resolveI18n(props.wordmark_i18n, locale) : ctx.tenant.business_name;
  const logo = props.logo_image_url || ctx.tenant.branding?.logo_url || null;
  const links = props.nav_links.map((l) => ({ href: l.href, label: resolveI18n(l.label_i18n, locale) }));
  const locales = readEnabledLocales(ctx.tenant);
  const menuLinks = [...links, ...categories.map((c) => ({ href: c.href, label: c.label }))];
  const hasSheet = menuLinks.length > 0 || locales.length > 1;

  return (
    <header data-boxes-header={rtl ? "rtl" : "ltr"} className={cn("z-40 w-full", props.sticky && "sticky top-0")}>
      <style href="bk-t1_boxes" precedence="bk-sections">
        {BOXES_SKIN_CSS}
      </style>
      <div className="relative z-10 bg-bk-primary pt-[env(safe-area-inset-top,0px)] text-bk-on-primary">
        <div className={cn("mx-auto flex h-[58px] max-w-[var(--look-room,72rem)] items-center gap-1 px-2 sm:gap-2 sm:px-4 lg:h-[68px]", rtl && "[direction:rtl]")}>
          {hasSheet && (
            <button
              ref={toggleRef}
              type="button"
              onClick={() => setOpen((o) => !o)}
              aria-label={chromeString(open ? "close" : "menu", locale)}
              aria-expanded={open}
              aria-controls={sheetId}
              className={cn(ICON_BTN, "sm:hidden")}
            >
              <MaterialIcon name={open ? "close" : "menu"} className="text-[26px]" />
            </button>
          )}
          <StoreLink
            href="/"
            onClick={close}
            aria-label={wordmark}
            className="flex min-h-11 min-w-0 items-center gap-2.5 rounded-[3px] px-1 focus-visible:outline-2 focus-visible:outline-bk-on-primary"
          >
            {logo && (
              <Image src={logo} alt="" width={36} height={36} sizes="36px" unoptimized={!isOptimizableImageHost(logo)} className="h-9 w-9 shrink-0 rounded-[2px] bg-bk-surface-alt object-contain" />
            )}
            <span translate="no" className={cn(WHOLE_WORDS_LINE, "font-bk-display font-bold leading-[1.5]", wordmark.length > 14 ? "text-[20px] lg:text-[24px]" : "text-[27px] lg:text-[34px]")}>
              {wordmark}
            </span>
          </StoreLink>
          <nav className="ms-4 hidden shrink-0 items-center gap-5 sm:flex lg:ms-8 lg:gap-7">
            {links.map((l) => (
              <StoreLink
                key={`${l.href}-${l.label}`}
                href={l.href}
                className="inline-flex min-h-11 items-center whitespace-nowrap font-bk-body text-[15px] font-medium decoration-2 underline-offset-8 hover:underline focus-visible:outline-2 focus-visible:outline-bk-on-primary"
              >
                {l.label}
              </StoreLink>
            ))}
          </nav>
          <div className="ms-auto flex shrink-0 items-center">
            {locales.length > 1 && <LocaleSwitch locales={locales} current={locale} variant="pill" className="me-2 hidden sm:flex" />}
            {props.show_search && (
              <StoreLink href="/search" aria-label={chromeString("search", locale)} className={ICON_BTN}>
                <MaterialIcon name="search" className="text-[26px]" />
              </StoreLink>
            )}
            {props.show_cart && (
              <StoreLink href="/cart" aria-label={`${chromeString("cart", locale)} (${count})`} className={ICON_BTN}>
                <MaterialIcon name="shopping_bag" className="text-[26px]" />
                {count > 0 && (
                  <span key={count} data-cart-count className="boxes-count absolute end-0.5 top-0.5 inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-[2px] bg-bk-danger px-1 font-bk-display text-[12px] font-bold leading-none tabular-nums text-bk-surface-alt">
                    {count}
                  </span>
                )}
              </StoreLink>
            )}
          </div>
        </div>
        {/* The lip of the lid. */}
        <div aria-hidden="true" className="h-[7px] bg-[color-mix(in_srgb,var(--bk-primary)_80%,black)] shadow-[0_3px_5px_rgb(0_0_0/0.28)]" />
      </div>
      {hasSheet && (
        <MobileMenuSheet
          id={sheetId}
          open={open}
          onClose={close}
          sheetRef={sheetRef}
          links={menuLinks}
          linkClassName="flex min-h-[58px] items-center font-bk-display text-[23px] font-semibold active:opacity-60"
          locale={locale}
          enabledLocales={locales}
          className={cn("boxes-sheet mx-2.5 max-h-[calc(100dvh-6rem)] overflow-y-auto rounded-b-[3px] bg-bk-surface-alt px-5 pb-3 pt-2 shadow-[0_18px_24px_-12px_rgb(0_0_0/0.5)]", rtl && "[direction:rtl]")}
        />
      )}
    </header>
  );
}
