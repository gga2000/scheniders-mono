// =====================================================================
// Section — sticky_cta_bar
// =====================================================================
// Sticky bottom CTA bar (mobile only). Renders a primary action button
// plus an optional secondary kind (WhatsApp, call, or none). When
// `show_total` is enabled and the bar is on the cart page,
// the live cart subtotal is read from `useCart()`. With
// `show_product_price` on a product page, the product's own price sits
// beside the primary button and the bar steps aside while the in-page
// order form's submit button is on screen (no duplicate CTA).
//
// A button that links to the checkout shows only while the cart holds
// something, on every page: with nothing to finish there is no «كمّل طلبك»
// into an empty checkout, as the cart summary's own button waits. The bar
// keeps its WhatsApp or call button meanwhile, as its one button; with
// neither there is no bar.
// =====================================================================
// Client half of `sticky_cta_bar` — the component (hooks / browser APIs). The
// schema, defaults and registry entry live in `./sticky_cta_bar.tsx` so the
// definition is server-safe; only this module ships to the browser.
//
// Slice 1f (spec §1.8): `primary_kind: "form_aware"` (label and tap from
// the express form's progress, never a submit), `style: "soft"` (the
// express buttons' look, no ink outline), `secondary_display: "icon"` (a
// 52px WhatsApp square, prefilled with the product). With none of them set
// the markup is today's, byte for byte (_sticky-cta-baseline-snapshot).
// =====================================================================

"use client";

import * as React from "react";
import { resolveI18n } from "@scheniders/shared";
import { ChunkyButton, ChunkyLink, MaterialIcon, WhatsAppIcon } from "./helpers/primitives";
import { useStoreBase } from "./helpers/store-context";
import { formatPieces, formatPrice } from "./helpers/format";
import { useCart, useCartHydrated } from "./helpers/cart-store";
import { useExpressFormProgress, useExpressOrderStore } from "./helpers/express-order-store";
import { usePageButton } from "./helpers/page-button";
import { readsRtl } from "./helpers/reading";
import { SCREEN_BAR_LAYER, cn } from "./helpers/utils";
import { resolveTenantWhatsapp, resolveTenantPhone, whatsappDigits } from "./helpers/whatsapp";
import { fs } from "./faq_contact_split.strings";
import { displayNameOf } from "./pdp_express/identity-label";
import type { ClientSectionContext } from "./_types";
import type { Props } from "./sticky_cta_bar";
import { handOffToForm, stickyPrimary, stickyWhatsappHref } from "./sticky_cta_bar.form-aware";
import { SoftPrice, SoftPrimary, SoftSecondary, IconSecondary } from "./sticky_cta_bar.soft";
import { ss } from "./sticky_cta_bar.strings";
import { STICKY_TWIN_ATTR } from "./helpers/sticky-twin";

const DEFAULT_SCROLL_TARGET_ID = "direct-order";

/** Whether a link opens the store's checkout: "/checkout", the path the
 *  link picker stores for it, with any query or fragment. */
function opensCheckout(href: string): boolean {
  return /^\/checkout\/?(?:[?#]|$)/.test(href);
}

/** Listens for the in-page order form; `true` while it is on screen.
 *  "submit" watches the form's submit button (SSR + missing target →
 *  `false`, the bar stays visible). "form" watches the whole form and
 *  starts `true` so a first-screen form is never covered on first paint;
 *  a missing target turns it `false` after mount. */
function useFormSubmitVisible(
  targetId: string,
  enabled: boolean,
  mode: "submit" | "form",
): boolean {
  const [visible, setVisible] = React.useState(enabled && mode === "form");
  React.useEffect(() => {
    if (!enabled) return;
    const form = document.getElementById(targetId);
    const target =
      mode === "form"
        ? form
        : document.querySelector<HTMLElement>(
            `#${CSS.escape(targetId)} button[type=submit]`,
          );
    if (!target) {
      if (mode === "form") setVisible(false);
      return;
    }
    // On a slow phone several reports arrive in one call, oldest first; only
    // the last says where the form is now.
    const observer = new IntersectionObserver(
      (entries) => setVisible(entries.at(-1)?.isIntersecting ?? false),
      { threshold: mode === "form" ? 0 : 0.5 },
    );
    observer.observe(target);
    return () => observer.disconnect();
  }, [targetId, enabled, mode]);
  return visible;
}

/** `true` while the page's opening order button (marked with
 *  STICKY_TWIN_ATTR) is on screen. It starts `true` when enabled, because
 *  that button is on the first screen: the bar never shows for a moment
 *  and then slides away. A page without the button turns it `false` after
 *  mount. */
function useTwinButtonVisible(enabled: boolean): boolean {
  const [visible, setVisible] = React.useState(enabled);
  React.useEffect(() => {
    if (!enabled) return;
    const twin = document.querySelector<HTMLElement>(`[${STICKY_TWIN_ATTR}]`);
    if (!twin) {
      setVisible(false);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => setVisible(entries.at(-1)?.isIntersecting ?? false),
      { threshold: 0.5 },
    );
    observer.observe(twin);
    return () => observer.disconnect();
  }, [enabled]);
  return visible;
}

/** `true` while the page's own order button (helpers/page-button) is in reach.
 *  It starts `true` when enabled and stays so until the cart has been read in:
 *  only then is it known whether the page has something to order, and a
 *  button for it. */
function usePageButtonVisible(enabled: boolean): boolean {
  const drawn = usePageButton((s) => s.button);
  const cartLoaded = useCartHydrated();
  const [visible, setVisible] = React.useState(true);
  React.useEffect(() => {
    if (!enabled || !cartLoaded) return;
    // The button is handed over as the page is put on screen: after `drawn`
    // was read for this bar, and before this runs.
    const { button } = usePageButton.getState();
    if (!button) {
      setVisible(false);
      return;
    }
    // Under a header that stays on top the button is not in reach either.
    const header = document.querySelector<HTMLElement>("[data-section-type=site_header]")?.offsetHeight ?? 0;
    const observer = new IntersectionObserver(
      (entries) => setVisible(entries.at(-1)?.isIntersecting ?? false),
      { rootMargin: `-${header}px 0px 0px 0px`, threshold: 0.5 },
    );
    observer.observe(button);
    return () => observer.disconnect();
  }, [enabled, cartLoaded, drawn]);
  return enabled && visible;
}

/** Live product price for the bar: bold current price, compare-at struck
 *  through when the product is on sale. */
function ProductPrice({
  price,
  compareAt,
  locale,
}: {
  price: number;
  compareAt: number | null;
  locale: "ar" | "en" | "ku";
}) {
  const onSale = compareAt != null && compareAt > price;
  return (
    <div
      className="flex flex-col leading-tight pl-1 tabular-nums"
      data-product-price
    >
      {onSale && (
        <s className="font-label text-[11px] text-bk-ink-faint">
          <bdi>{formatPrice(compareAt, locale)}</bdi>
        </s>
      )}
      <span className="font-display font-black text-base whitespace-nowrap">
        <bdi>{formatPrice(price, locale)}</bdi>
      </span>
    </div>
  );
}

export function StickyCtaBarRender({
  props,
  ctx,
}: {
  props: Props;
  ctx: ClientSectionContext;
}) {
  const locale = ctx.runtime.locale;
  const base = useStoreBase();
  const primaryLabel = resolveI18n(props.primary_label_i18n, locale);
  const secondaryLabel = resolveI18n(props.secondary_label_i18n, locale);
  const subtotal = useCart((s) => s.getTotal());
  const itemCount = useCart((s) => s.getItemCount());
  const product = ctx.product;
  const showProductPrice = props.show_product_price === true && !!product;
  const scrollTargetId = props.scroll_target_id || DEFAULT_SCROLL_TARGET_ID;
  const formSubmitVisible = useFormSubmitVisible(
    scrollTargetId,
    showProductPrice,
    props.hide_while ?? "submit",
  );
  const twinVisible = useTwinButtonVisible(showProductPrice && props.hide_with === "hero_button");
  const pageButtonVisible = usePageButtonVisible(props.hide_with === "page_button");
  const hidden = pageButtonVisible || (showProductPrice && (formSubmitVisible || twinVisible));
  const soft = props.style === "soft";
  const rtl = readsRtl(locale);

  // form_aware: the express form's progress for this product, and the
  // watch that makes the form mark its receipt and submit for the tap.
  const formAware = props.primary_kind === "form_aware";
  const productId = product?.id ?? "";
  const progress = useExpressFormProgress(productId);
  const watchForm = useExpressOrderStore((s) => s.watchForm);
  React.useEffect(() => {
    if (!formAware || !productId) return;
    return watchForm(productId);
  }, [formAware, productId, watchForm]);

  // Resolve through the canonical store contact so this bar uses the same
  // store-wide WhatsApp number as every other section (with an optional
  // per-bar override).
  const waNumber = resolveTenantWhatsapp(ctx.tenant, props.whatsapp_override);
  const callNumber = resolveTenantPhone(ctx.tenant, props.whatsapp_override);

  const primaryKind = props.primary_kind ?? "link";
  // A link to the checkout has nothing to finish while the cart is empty,
  // so the button waits until the shopper adds something, on a product
  // page as on the cart page. The cart loads after mount (skipHydration),
  // so the server and the first paint draw the bar without it.
  const primaryWaits = primaryKind === "link" && opensCheckout(props.primary_href) && itemCount === 0;
  // While it waits, the WhatsApp or call button is the bar's one button:
  // labelled and across the bar. The square is for beside the order button.
  const iconSecondary = props.secondary_display === "icon" && !primaryWaits;
  const secondaryHref = (() => {
    if (props.secondary_kind === "whatsapp" && waNumber && iconSecondary && product) {
      // The icon opens the chat with the product named (spec §1.8).
      const message =
        resolveI18n(props.whatsapp_prefill_i18n, locale) || ss("waPrefill", locale);
      return stickyWhatsappHref(waNumber, message.split("{product}").join(displayNameOf(product)));
    }
    if (props.secondary_kind === "whatsapp" && waNumber) {
      return `https://wa.me/${whatsappDigits(waNumber)}`;
    }
    if (props.secondary_kind === "call" && callNumber) {
      return `tel:${callNumber}`;
    }
    return null;
  })();

  // The checkout form keeps its own order button at the bottom of the screen
  // (checkout_form/order-bar); a second bar would cover it.
  if (ctx.runtime.page_id === "checkout") return null;
  if (!primaryLabel) return null;
  if (primaryKind === "link" && !props.primary_href) return null;
  // The bar is there for its buttons: with the order button waiting and no
  // WhatsApp or call button to show, there is no bar.
  if (primaryWaits && !secondaryHref) return null;
  const primary = formAware ? stickyPrimary(progress, primaryLabel, locale) : null;

  const primaryHref =
    props.primary_href.startsWith("/")
      ? `${base}${props.primary_href}`
      : props.primary_href;

  const scrollToForm = () => {
    const target = document.getElementById(scrollTargetId);
    if (!target) return;
    const reduce = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    target.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
    target
      .querySelector<HTMLElement>("input, select, textarea")
      ?.focus({ preventScroll: true });
  };

  // The one tap handler for both button kinds: form_aware hands off to the
  // form (never submitting it), scroll_to_form scrolls as it always has.
  const onPrimary = primary
    ? () => handOffToForm(primary.target, scrollToForm, productId)
    : scrollToForm;
  const scrolls = primaryKind !== "link";
  const secondaryName =
    props.secondary_kind === "call" ? fs("call", locale) : fs("whatsapp", locale);

  if (soft) {
    return (
      <>
        {/* In-flow spacer so the fixed bar never covers the last section. */}
        <div aria-hidden="true" data-bottom-bar="" className="h-20 sm:hidden" />
        <div
          className={cn(
            "fixed inset-x-0 bottom-0 flex items-center gap-2 border-t border-bk-divider bg-bk-surface px-bk-xs pt-bk-xs sm:hidden",
            SCREEN_BAR_LAYER,
            rtl && "flex-row-reverse",
            "transition-[transform,opacity] duration-bk-base motion-reduce:transition-none",
            hidden && "pointer-events-none translate-y-full opacity-0",
          )}
          aria-hidden={hidden || undefined}
          inert={hidden || undefined}
          // Clear the iPhone home indicator.
          style={{ paddingBottom: "max(var(--bk-space-xs, 0.5rem), env(safe-area-inset-bottom))" }}
          role="region"
          aria-label={ss("region", locale)}
          data-sticky-style="soft"
          data-bottom-bar=""
        >
          {!primaryWaits && (
            <SoftPrimary
              label={primary?.label ?? primaryLabel}
              sub={primary?.sub ?? null}
              stage={primary?.stage ?? null}
              rtl={rtl}
              href={scrolls ? null : primaryHref}
              onClick={scrolls ? onPrimary : undefined}
            />
          )}
          {showProductPrice && product && (
            <SoftPrice
              price={product.price}
              compareAt={product.compare_at_price ?? null}
              locale={locale}
            />
          )}
          {secondaryHref &&
            (iconSecondary ? (
              <IconSecondary
                href={secondaryHref}
                kind={props.secondary_kind === "call" ? "call" : "whatsapp"}
                name={secondaryName}
              />
            ) : (
              <SoftSecondary
                href={secondaryHref}
                kind={props.secondary_kind === "call" ? "call" : "whatsapp"}
                label={secondaryLabel || secondaryName}
                rtl={rtl}
                alone={primaryWaits}
              />
            ))}
        </div>
      </>
    );
  }

  return (
    <>
      {/* In-flow spacer so the fixed bar never covers the last section. */}
      <div aria-hidden="true" data-bottom-bar="" className="h-20 sm:hidden" />
    <div
      className={cn(
        "fixed bottom-0 inset-x-0 sm:hidden backdrop-blur px-bk-xs pt-bk-xs flex items-center gap-bk-xs shadow-[0_-6px_0_0_rgba(26,26,26,0.06)]",
        SCREEN_BAR_LAYER,
        "transition-[transform,opacity] duration-bk-base motion-reduce:transition-none",
        hidden && "translate-y-full opacity-0 pointer-events-none",
      )}
      aria-hidden={hidden || undefined}
      inert={hidden || undefined}
      style={{
        backgroundColor:
          "color-mix(in srgb, var(--bk-surface, #ffffff) 95%, transparent)",
        borderTop:
          "var(--bk-border-thickness, 3px) solid var(--bk-ink, #1a1a1a)",
        // Clear the iPhone home indicator.
        paddingBottom:
          "max(var(--bk-space-xs, 0.5rem), env(safe-area-inset-bottom))",
      }}
      role="region"
      aria-label={ss("region", locale)}
      data-bottom-bar=""
    >
      {props.show_total && (
        <div className="flex flex-col leading-tight pl-1">
          <span className="font-label font-bold text-[10px] uppercase tracking-[0.2em] text-bk-ink-faint">
            {formatPieces(itemCount, locale)}
          </span>
          <span className="font-display font-black text-base">
            <bdi>{formatPrice(subtotal, locale)}</bdi>
          </span>
        </div>
      )}
      {showProductPrice && product && (
        <ProductPrice
          price={product.price}
          compareAt={product.compare_at_price ?? null}
          locale={locale}
        />
      )}
      {secondaryHref && iconSecondary && (
        <IconSecondary
          href={secondaryHref}
          kind={props.secondary_kind === "call" ? "call" : "whatsapp"}
          name={secondaryName}
        />
      )}
      {secondaryHref && !iconSecondary && (
        // A styled anchor — not a <button> nested in an <a> (invalid HTML,
        // double tab stop).
        <ChunkyLink
          href={secondaryHref}
          target={props.secondary_kind === "whatsapp" ? "_blank" : undefined}
          rel={
            props.secondary_kind === "whatsapp"
              ? "noopener noreferrer"
              : undefined
          }
          aria-label={secondaryLabel || secondaryName}
          bg="success"
          size="md"
          className={primaryWaits ? "flex-1" : undefined}
        >
          {props.secondary_kind === "whatsapp" ? (
            // In the shop with the boutique footer it casts the same hard shadow as the one there.
            <WhatsAppIcon className="w-5 h-5 [[data-store-root]:has([data-footer-layout=boutique])_&]:drop-shadow-[1px_1px_0px_#1a1a1a]" />
          ) : (
            <MaterialIcon name="call" />
          )}
          {secondaryLabel}
        </ChunkyLink>
      )}
      {primaryWaits ? null : scrolls ? (
        <ChunkyButton
          type="button"
          bg="pink"
          size="md"
          className="flex-1"
          onClick={onPrimary}
        >
          {primary?.label ?? primaryLabel}
          {primary?.sub && <span className="text-xs">{primary.sub}</span>}
        </ChunkyButton>
      ) : (
        <ChunkyLink href={primaryHref} bg="pink" size="md" className="flex-1">
          {primaryLabel}
        </ChunkyLink>
      )}
    </div>
    </>
  );
}
