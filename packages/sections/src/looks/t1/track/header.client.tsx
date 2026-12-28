"use client";

// =====================================================================
// Track look — header
// =====================================================================
// The first lane of the track: the shop's name painted at the reading side,
// menu, search and cart after it, one lane line under it. The menu opens as
// lanes too: each page a wide line, then the sections with their counts,
// then the languages. It also carries the page skin (skin.css) and paints
// the shopper's own size on every card (LaneMark).
// =====================================================================

import Image from "next/image";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { resolveI18n } from "@scheniders/shared";
import type { LookHeaderProps } from "../../types";
import { useCart } from "../../../helpers/cart-store";
import { useCartBump } from "../../../helpers/cart-bump";
import { chromeString } from "../../../helpers/chrome-strings";
import { isOptimizableImageHost } from "../../../helpers/image";
import { LocaleSwitch, readEnabledLocales } from "../../../helpers/locale-switch";
import { MaterialIcon } from "../../../helpers/primitives";
import { readsRtl, WHOLE_WORDS_LINE } from "../../../helpers/reading";
import { StoreLink } from "../../../helpers/store-context";
import { cn } from "../../../helpers/utils";
import { MobileMenuSheet, useMenuSheet, type NavLink } from "../../../site_header.menu";
import { useTakenLanes } from "./lane-memory";
import { SKIN_CSS } from "./skin.css";

/** Paints the sizes this shopper took, wherever a card lists its sizes: one
 *  rule for the page, so no card needs code in the browser. Solid paint when
 *  the size is there, an empty box when it has sold out. */
function LaneMark({ tenantId }: { tenantId: string }) {
  const taken = useTakenLanes(tenantId);
  // A size is the merchant's own text: only plain characters go in a selector.
  const mine = [taken.number, taken.letter].filter((s): s is string => s !== undefined && /^[\p{L}\p{N} .,/+-]{1,16}$/u.test(s));
  if (mine.length === 0) return null;
  const at = (stock: string) => mine.map((s) => `[data-tk-size="${s}"][data-tk-stock="${stock}"]`).join(",");
  // On the product page the same size is underlined among the choices, never
  // chosen for the shopper.
  const chips = mine.map((s) => `[data-axis-value="${s}"]:not([aria-pressed=true])`).join(",");
  return (
    <style data-lane-mark>
      {`${at("in")}{background:var(--paint);color:var(--bk-surface)}${at("out")}{box-shadow:inset 0 0 0 2px var(--paint)}${chips}{box-shadow:inset 0 -6px 0 currentColor}`}
    </style>
  );
}

export function TrackHeader({ props, ctx, categories }: LookHeaderProps) {
  const locale = ctx.runtime.locale;
  const rtl = readsRtl(locale);
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  const sheetId = useId();
  const sheetRef = useRef<HTMLDivElement | null>(null);
  const toggleRef = useRef<HTMLButtonElement | null>(null);
  useMenuSheet({ open, onClose: close, sheetRef, toggleRef });

  // The cart lives on this device: its count shows once the page is mounted,
  // so the server's markup and the first client render agree.
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const cartCount = useCart((s) => s.getItemCount());
  const count = mounted ? cartCount : 0;
  const bumped = useCartBump();

  const logo = props.logo_image_url || ctx.tenant.branding?.logo_url || null;
  const wordmark = (props.wordmark_i18n ? resolveI18n(props.wordmark_i18n, locale) : "") || ctx.tenant.business_name;
  const pages: NavLink[] = props.nav_links.map((l) => ({ href: l.href, label: resolveI18n(l.label_i18n, locale) }));
  const links: NavLink[] = [...pages, ...categories.map((c) => ({ href: c.href, label: c.label }))];
  const locales = readEnabledLocales(ctx.tenant);
  const hasSheet = links.length > 0 || locales.length > 1;

  return (
    <header data-rtl={rtl || undefined} className={cn("tk-top", rtl && "[direction:rtl]")}>
      <style href="bk-t1_track" precedence="bk-sections">
        {SKIN_CSS}
      </style>
      <LaneMark tenantId={ctx.tenant.id} />
      <div className="tk-bar">
        <StoreLink href="/" onClick={close} aria-label={wordmark} className="tk-brand">
          {logo && (
            <Image src={logo} alt="" width={40} height={40} sizes="40px" unoptimized={!isOptimizableImageHost(logo)} className="h-10 w-10 shrink-0 object-cover" />
          )}
          <span translate="no" className={WHOLE_WORDS_LINE}>{wordmark}</span>
        </StoreLink>
        {pages.length > 0 && (
          <nav className="tk-nav">
            {pages.map((l) => (
              <StoreLink key={`${l.href}-${l.label}`} href={l.href}>
                {l.label}
              </StoreLink>
            ))}
          </nav>
        )}
        <div className="tk-tools">
          {locales.length > 1 && <LocaleSwitch locales={locales} current={locale} variant="pill" className="tk-lang" />}
          {props.show_search && (
            <StoreLink href="/search" aria-label={chromeString("search", locale)} className="tk-tool">
              <MaterialIcon name="search" className="text-[26px]" />
            </StoreLink>
          )}
          {props.show_cart && (
            <StoreLink href="/cart" aria-label={`${chromeString("cart", locale)} (${count})`} className="tk-tool" data-header-cart="">
              <MaterialIcon name="shopping_bag" className="text-[26px]" />
              {count > 0 && (
                <span data-cart-count="" className={cn("tk-count", bumped && "scale-125")}>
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
              className="tk-tool tk-menu"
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
          links={links}
          linkClassName="tk-sheet-link"
          locale={locale}
          enabledLocales={locales}
          className="tk-sheet"
          allWidths
        />
      )}
    </header>
  );
}
