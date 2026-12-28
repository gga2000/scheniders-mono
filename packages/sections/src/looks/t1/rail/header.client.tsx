"use client";

// The rail look's header: menu, the shop's name in the middle, search and
// bag, with the rail as its lower edge. On the home page the opening has the
// rail itself, so the header's own appears only once that has scrolled away.

import Image from "next/image";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { resolveI18n } from "@scheniders/shared";
import { useCart } from "../../../helpers/cart-store";
import { isOptimizableImageHost } from "../../../helpers/image";
import { LocaleSwitch, readEnabledLocales } from "../../../helpers/locale-switch";
import { MaterialIcon } from "../../../helpers/primitives";
import { readsRtl, WHOLE_WORDS_LINE } from "../../../helpers/reading";
import { StoreLink } from "../../../helpers/store-context";
import { cn } from "../../../helpers/utils";
import { useMenuSheet } from "../../../site_header.menu";
import type { LookHeaderProps } from "../../types";
import { RailLine, RailStyle } from "./parts";
import { columnsCss, SKIN_CSS } from "./skin";
import { railString } from "./strings";

const HEADER_CSS = `
@supports (animation-timeline:scroll()){
@keyframes ra-header-rail{from{opacity:0}to{opacity:1}}
.ra-header[data-home] .ra-header-rail{animation:ra-header-rail linear both;animation-timeline:scroll(root);animation-range:60px 160px}
}
@supports not (animation-timeline:scroll()){.ra-header[data-home] .ra-header-rail{display:none}}
@keyframes ra-menu{from{opacity:0;transform:translateY(-10px)}}
@media (prefers-reduced-motion:no-preference){.ra-menu{animation:ra-menu .35s ease-out}}
`;

const FOCUS = "focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-bk-primary";
const ICON_BTN = cn("relative inline-flex h-12 w-11 shrink-0 items-center justify-center text-bk-ink transition-opacity duration-bk-fast hover:opacity-65", FOCUS);

export function RailHeader({ props, ctx, categories }: LookHeaderProps) {
  const locale = ctx.runtime.locale;
  const rtl = readsRtl(locale);
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  const sheetId = useId();
  const sheetRef = useRef<HTMLDivElement | null>(null);
  const toggleRef = useRef<HTMLButtonElement | null>(null);
  useMenuSheet({ open, onClose: close, sheetRef, toggleRef });

  // The bag lives in localStorage: empty on the server, counted after mount.
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const inBag = useCart((s) => s.getItemCount());
  const count = mounted ? inBag : 0;

  const name = resolveI18n(props.wordmark_i18n, locale).trim() || ctx.tenant.business_name;
  const logo = props.logo_image_url || ctx.tenant.branding?.logo_url || null;
  const links = props.nav_links.map((l) => ({ href: l.href, label: resolveI18n(l.label_i18n, locale) }));
  const locales = readEnabledLocales(ctx.tenant);

  return (
    <header
      className={cn("ra-header relative z-40 w-full bg-bk-surface pt-[env(safe-area-inset-top,0px)] text-bk-ink", rtl ? "[direction:rtl] text-right" : "text-left")}
      data-home={ctx.runtime.page_id === "home" ? "" : undefined}
    >
      <RailStyle />
      <style href="bk-t1_rail" precedence="bk-sections">
        {SKIN_CSS + HEADER_CSS}
      </style>
      <style href={`bk-t1_rail-${rtl ? "rtl" : "ltr"}`} precedence="bk-sections">
        {columnsCss(rtl)}
      </style>
      <div className="mx-auto grid h-16 max-w-[calc(var(--look-room,80rem)+2rem)] grid-cols-[1fr_auto_1fr] items-center px-2.5 lg:h-20 lg:px-8">
        <div className="flex min-w-0 items-center">
          <button
            ref={toggleRef}
            type="button"
            onClick={() => setOpen((o) => !o)}
            aria-label={railString(open ? "close" : "menu", locale)}
            aria-expanded={open}
            aria-controls={sheetId}
            className={cn(ICON_BTN, "lg:hidden")}
          >
            <MaterialIcon name={open ? "close" : "menu"} className="text-[26px]" />
          </button>
          <nav className="hidden items-center gap-8 lg:flex">
            {links.map((l) => (
              <StoreLink
                key={`${l.href}-${l.label}`}
                href={l.href}
                className={cn("inline-flex min-h-11 items-center whitespace-nowrap font-bk-body text-[15px] decoration-1 underline-offset-8 hover:underline", FOCUS)}
              >
                {l.label}
              </StoreLink>
            ))}
          </nav>
        </div>

        <StoreLink href="/" onClick={close} className={cn("flex min-h-11 min-w-0 max-w-[54vw] items-center justify-center gap-3 px-2", FOCUS)}>
          {logo && (
            <Image src={logo} alt="" width={36} height={36} sizes="36px" unoptimized={!isOptimizableImageHost(logo)} className="h-9 w-9 shrink-0 object-contain" />
          )}
          <span className={cn(WHOLE_WORDS_LINE, "text-center font-bk-display text-[25px] font-medium leading-[1.7] lg:text-[32px]")}>{name}</span>
        </StoreLink>

        <div className="flex items-center justify-self-end">
          <LocaleSwitch locales={locales} current={locale} variant="pill" className="me-3 hidden lg:flex" />
          {props.show_search && (
            <StoreLink href="/search" aria-label={railString("search", locale)} className={ICON_BTN}>
              <MaterialIcon name="search" className="text-[25px]" />
            </StoreLink>
          )}
          {props.show_cart && (
            <StoreLink href="/cart" aria-label={`${railString("cart", locale)} (${count})`} className={ICON_BTN}>
              <MaterialIcon name="shopping_bag" className="text-[25px]" />
              {count > 0 && (
                <span className="absolute right-0 top-1 inline-flex h-[18px] min-w-[18px] items-center justify-center bg-bk-accent px-1 font-bk-body text-[11px] font-semibold tabular-nums text-bk-on-accent">
                  {count}
                </span>
              )}
            </StoreLink>
          )}
        </div>
      </div>
      <RailLine className="ra-header-rail absolute inset-x-0 top-full" />

      {open && (
        <div
          id={sheetId}
          ref={sheetRef}
          role="dialog"
          aria-modal="true"
          aria-label={railString("menu", locale)}
          className="ra-menu absolute inset-x-0 top-full h-[calc(100dvh-4rem)] overflow-y-auto overscroll-contain bg-bk-surface pb-10 lg:hidden"
        >
          <RailLine className="sticky top-0 z-10" />
          <nav className="px-5 pt-5">
            <ul>
              {categories.map((c) => (
                <li key={c.id}>
                  <StoreLink href={c.href} onClick={close} className={cn("flex min-h-14 items-center gap-4 py-1.5", FOCUS)}>
                    <span className="relative h-14 w-9 shrink-0 overflow-hidden bg-bk-surface-alt">
                      {c.image && (
                        <Image src={c.image} alt="" fill sizes="72px" unoptimized={!isOptimizableImageHost(c.image)} className="object-cover" />
                      )}
                    </span>
                    <span className="font-bk-display text-[27px] leading-[1.6]">{c.label}</span>
                    <bdi className="font-bk-body text-sm tabular-nums text-bk-ink-soft">{c.count}</bdi>
                  </StoreLink>
                </li>
              ))}
            </ul>
            <ul className={cn(categories.length > 0 && "mt-4 border-t border-bk-ink/15 pt-4")}>
              {links.map((l) => (
                <li key={`m-${l.href}-${l.label}`}>
                  <StoreLink
                    href={l.href}
                    onClick={close}
                    className={cn("flex min-h-12 items-center", categories.length > 0 ? "font-bk-body text-[17px]" : "font-bk-display text-[27px] leading-[1.7]", FOCUS)}
                  >
                    {l.label}
                  </StoreLink>
                </li>
              ))}
            </ul>
            <LocaleSwitch locales={locales} current={locale} variant="row" className="mt-6" />
          </nav>
        </div>
      )}
    </header>
  );
}
