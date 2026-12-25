"use client";

// What every header of these looks knows: the shop's name and logo, the
// links, the cart count and the menu's dialog behaviour. How it looks is
// each header's own business.

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { resolveI18n } from "@scheniders/shared";
import type { LookHeaderProps } from "../../types";
import { useCart } from "../../../helpers/cart-store";
import { useCartBump } from "../../../helpers/cart-bump";
import { chromeString } from "../../../helpers/chrome-strings";
import { readEnabledLocales } from "../../../helpers/locale-switch";
import { readsRtl } from "../../../helpers/reading";
import { resolveTenantWhatsapp, whatsappDigits } from "../../../helpers/whatsapp";
import { useMenuSheet } from "../../../site_header.menu";

export function useChrome({ props, ctx, categories }: LookHeaderProps) {
  const locale = ctx.runtime.locale;
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  const sheetRef = useRef<HTMLDivElement | null>(null);
  const toggleRef = useRef<HTMLButtonElement | null>(null);
  const sheetId = useId();
  useMenuSheet({ open, onClose: close, sheetRef, toggleRef });

  // The cart lives in the browser: its count shows after mount, so the
  // server's page and the first client render agree.
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const items = useCart((s) => s.getItemCount());
  const count = mounted ? items : 0;
  const bump = useCartBump();
  const whatsapp = resolveTenantWhatsapp(ctx.tenant);

  return {
    locale,
    rtl: readsRtl(locale),
    isHome: ctx.runtime.page_id === "home",
    name: props.wordmark_i18n ? resolveI18n(props.wordmark_i18n, locale) : ctx.tenant.business_name,
    logo: props.logo_image_url || ctx.tenant.branding?.logo_url || null,
    links: props.nav_links.map((l) => ({ href: l.href, label: resolveI18n(l.label_i18n, locale) })),
    categories,
    locales: readEnabledLocales(ctx.tenant),
    whatsappHref: whatsapp ? `https://wa.me/${whatsappDigits(whatsapp)}` : null,
    showSearch: props.show_search,
    showCart: props.show_cart,
    count,
    bump,
    cartLabel: `${chromeString("cart", locale)} (${count})`,
    open,
    toggle: () => setOpen((o) => !o),
    close,
    sheetId,
    sheetRef,
    toggleRef,
  };
}

export type Chrome = ReturnType<typeof useChrome>;
