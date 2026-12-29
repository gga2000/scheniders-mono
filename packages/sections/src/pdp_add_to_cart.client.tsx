// =====================================================================
// Section — pdp_add_to_cart
// =====================================================================
// Primary CTA cluster for the PDP: add-to-cart button + optional
// WhatsApp button + quantity picker. Optionally pins itself to the
// bottom of the viewport on mobile.
// =====================================================================
// Client half of `pdp_add_to_cart` — the component (hooks / browser APIs). The
// schema, defaults and registry entry live in `./pdp_add_to_cart.tsx` so the
// definition is server-safe; only this module ships to the browser.
// =====================================================================

"use client";

import Image from "next/image";
import { useEffect, useId, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { resolveI18n, pixelContentsFromItems, resolveTierPrice, qtyLabel, productSoldBy, type LocaleCode } from "@scheniders/shared";
import { focusVariantPicker, pickerOnPage, stockLeftFor, useSelectedVariant, useVariantStore, variantPickerAnchor } from "./helpers/variant-store";
import { trackPixel, trackProductView } from "./helpers/pixels";
import { AddToCartButton } from "./helpers/add-to-cart-button";
import { boutiqueString } from "./helpers/boutique-strings";
import { ChunkyLink, MaterialIcon, WhatsAppIcon } from "./helpers/primitives";
import { boxBuilderPath, isBoxProduct } from "./helpers/box";
import { MAX_LINE_QUANTITY, useCart } from "./helpers/cart-store";
import { menuString } from "./helpers/menu-strings";
import { StoreLink, useStoreBase } from "./helpers/store-context";
import { VariantSelect } from "./helpers/variant-select";
import { formatPrice } from "./helpers/format";
import { isOptimizableImageHost } from "./helpers/image";
import { nameWidth } from "./helpers/name-width";
import { whatsappOrderLink, resolveTenantWhatsapp } from "./helpers/whatsapp";
import { readingRowClass, readingTextClass, readsRtl } from "./helpers/reading";
import { useReserveBottom } from "./helpers/reserve-bottom";
import { pinsOwnBuyBar } from "./helpers/own-buy-bar";
import { SCREEN_BAR_LAYER, cn } from "./helpers/utils";
import { OfferCards } from "./pdp_express/offer-cards.lazy";
import type { ClientSectionContext } from "./_types";
import type { Props } from "./pdp_add_to_cart";

/** How long the button says that the product went into the cart. */
const ADDED_MS = 1800;
/** Nearly all of the button in view: a share of 1 is never met at half pixels. */
const WHOLE = 0.97;
/** The room a header that stays in place takes from the page, as every anchor on it counts it (`scroll-mt-24`). */
const HEADER_PX = 96;

const WORDS = {
  sold_out: { ar: "نفد المخزون", en: "Out of stock", ku: "لە کۆگا نەماوە" },
  quantity: { ar: "الكمية", en: "Qty", ku: "بڕ" },
  fewer: { ar: "نقّص الكمية", en: "Decrease quantity", ku: "کەمکردنەوەی بڕ" },
  more: { ar: "زيد الكمية", en: "Increase quantity", ku: "زیادکردنی بڕ" },
} satisfies Record<string, Record<LocaleCode, string>>;

export function PdpAddToCartRender({
  props,
  ctx,
}: {
  props: Props;
  ctx: ClientSectionContext;
}) {
  const product = ctx.product;
  const locale = ctx.runtime.locale;
  const addItem = useCart((s) => s.addItem);
  const [qty, setQty] = useState(1);
  const variantSelectId = useId();
  // The variant comes from the shared store: a pdp_variants section or the
  // buy box on this page may have chosen it, and the inline select below
  // (shown only when no picker is on the page) writes to the same place.
  const chosen = useSelectedVariant(product);
  // The option the picker still waits for, where it asks for them one by one.
  const owedOption = useVariantStore((s) => Object.entries(s.picks[product?.id ?? ""] ?? {}).find(([, pick]) => !pick)?.[0]);
  const [asked, setAsked] = useState(false);
  const base = useStoreBase();

  // `adds` counts the taps that added something in this visit: the button
  // says so for a moment, and the way to the cart stays beside it.
  const [adds, setAdds] = useState(0);
  const [saysAdded, setSaysAdded] = useState(false);
  const inCart = useCart((s) => s.items.reduce((sum, i) => (i.product_id === product?.id ? sum + i.quantity : sum), 0));
  useEffect(() => {
    if (adds === 0) return;
    const timer = setTimeout(() => setSaysAdded(false), ADDED_MS);
    return () => clearTimeout(timer);
  }, [adds]);

  // The pinned bar is the same button as the inline one, so it stays down
  // while that button is on screen and is up whenever it is not: the options
  // and the quantity prices above it can fill a phone's first screen.
  const pinned = props.sticky_on_mobile && pinsOwnBuyBar(ctx.runtime);
  const inlineRef = useRef<HTMLDivElement>(null);
  const barRef = useRef<HTMLDivElement>(null);
  const [inlineOnScreen, setInlineOnScreen] = useState(true);
  useEffect(() => {
    const el = inlineRef.current;
    if (!pinned || !el || typeof IntersectionObserver === "undefined") return;
    // The bar steps aside once the whole button stands as high as the bar's own: the one goes, the other is behind it.
    // Any later and the two show together; at the button's first pixel, a short phone had neither within reach.
    const under = barRef.current ? Number.parseFloat(getComputedStyle(barRef.current).paddingBottom) || 0 : 0;
    const io = new IntersectionObserver((entries) => setInlineOnScreen((entries.at(-1)?.intersectionRatio ?? 0) >= WHOLE), {
      threshold: WHOLE,
      rootMargin: `-${HEADER_PX}px 0px -${under}px 0px`,
    });
    io.observe(el);
    return () => io.disconnect();
  }, [pinned]);
  // The end of the page keeps room for the pinned bar.
  const box = product != null && isBoxProduct(product);
  useReserveBottom(barRef, pinned && product != null && !box);

  // Pixel ViewContent: most templates sell with this section and no buy box.
  // trackProductView counts one view when both are on the page.
  const viewedId = product?.id;
  const viewedPrice = product?.price;
  useEffect(() => {
    if (!viewedId || typeof viewedPrice !== "number") return;
    trackProductView({ id: viewedId, price: viewedPrice });
  }, [viewedId, viewedPrice]);

  if (!product) return null;
  const rtl = readsRtl(locale);

  const primaryLabel = resolveI18n(props.primary_label_i18n, locale);
  const whatsappLabel = resolveI18n(props.whatsapp_label_i18n, locale);
  const note = resolveI18n(props.note_i18n, locale).trim();
  // Resolve through the canonical store contact (store-wide WhatsApp number,
  // with optional per-section override); whatsappOrderLink returns null for
  // missing/placeholder numbers, so the button only renders when usable.
  const tenantPhone = resolveTenantWhatsapp(ctx.tenant, props.whatsapp_override);
  const whatsappHref = whatsappOrderLink(
    tenantPhone,
    { name: product.name, price: formatPrice(product.price, locale) },
    locale,
  );
  const whatsappButton = whatsappHref && (
    // One link styled as the button, not a button inside a link: one
    // stop for the keyboard and one name for a screen reader.
    <ChunkyLink href={whatsappHref} target="_blank" rel="noopener noreferrer" bg="mint" size="lg" fullWidth>
      <WhatsAppIcon className="w-5 h-5" />
      {whatsappLabel}
    </ChunkyLink>
  );

  // A box is bought only full, so its page sends the shopper to the box
  // builder with this box chosen; the checkout refuses a box added empty.
  if (box) {
    return (
      <section className="px-4 py-4">
        <div data-box-cta className="mx-auto flex max-w-xl flex-col gap-bk-sm">
          <ChunkyLink href={`${base}${boxBuilderPath(product.id)}`} bg="pink" size="lg" fullWidth>
            <MaterialIcon name="grid_view" />
            {menuString("fill_box", locale)}
          </ChunkyLink>
          {whatsappButton}
        </div>
      </section>
    );
  }

  // Before a variant is chosen there is no stock to count — the product row's
  // own stock is not what a variant product sells — so the button reads as
  // waiting for the choice, not as sold out.
  // A product sold by variant with none in stock is sold out outright.
  const oos =
    chosen.soldOut || (!chosen.needsVariant && stockLeftFor(product, chosen.variant) <= 0);

  // The merchant's quantity ladder, which this section never applied: it sent
  // the base price for any quantity while the checkout resolved the ladder,
  // so a shopper buying into a price break was told their prices had changed
  // on submit. The line carries its base and ladder so the cart can re-apply
  // the ladder when the quantity changes there.
  //
  // A product sold by variant is bought as one of them, priced from the
  // variant row — the checkout refuses a variant-less line for it, so until
  // the shopper has chosen the button asks for the choice and leads to it.
  const chosenVariant = chosen.variant;
  const needsVariant = chosen.needsVariant;
  const basePrice = chosenVariant?.price ?? product.price;
  const unitPrice = resolveTierPrice(product.price_tiers, qty, basePrice);
  const cartLine = {
    product_id: product.id,
    variant_id: chosenVariant?.id ?? null,
    name: product.name,
    variant_name: chosenVariant?.name ?? null,
    price: unitPrice,
    quantity: qty,
    image_url: chosenVariant?.image_url ?? product.image_url ?? null,
    base_price: basePrice,
    ...(product.price_tiers ? { price_tiers: product.price_tiers } : {}),
  };

  const showAsk = asked && needsVariant && !oos;

  function handleAdd() {
    if (oos) return;
    if (needsVariant) {
      setAsked(true);
      if (chosen.pickerMounted) focusVariantPicker(cartLine.product_id);
      else document.getElementById(variantSelectId)?.focus();
      return;
    }
    setAsked(false);
    addItem(cartLine);
    setAdds((n) => n + 1);
    setSaysAdded(true);
    trackPixel(
      "AddToCart",
      pixelContentsFromItems([
        { product_id: cartLine.product_id, price: cartLine.price, quantity: cartLine.quantity },
      ]),
    );
  }

  /** The button's face; `words` is what it says while it is ready to add. */
  const face = (words: ReactNode) => (
    <>
      <MaterialIcon name={saysAdded && !oos ? "check" : "shopping_bag"} />
      {oos ? WORDS.sold_out[locale] : saysAdded ? boutiqueString("added", locale) : words}
    </>
  );
  const cartWords = adds > 0 && inCart > 0 ? boutiqueString("see_cart", locale, { count: inCart }) : null;

  const ctaCluster = (
    <div data-buy-cluster="" className="flex flex-col gap-bk-sm">
      {/* Its own option list only when the page has no picker: the server
          knows the page's sections, so the list is not drawn first and
          then dropped once the picker loads. */}
      {chosen.soldByVariant && !chosen.pickerMounted && !pickerOnPage(ctx.runtime) && (
        <div {...variantPickerAnchor(product.id)}>
          <VariantSelect
            id={variantSelectId}
            variants={chosen.variants}
            value={chosen.variant?.id ?? null}
            onChange={chosen.select}
            locale={locale}
            basePrice={product.price}
            invalid={showAsk}
          />
        </div>
      )}
      {showAsk && (
        <p role="alert" data-choose-first className={cn("font-bk-body text-sm font-semibold text-bk-danger", rtl && "text-right [direction:rtl]")}>
          {boutiqueString("choose_first", locale, { label: owedOption ?? boutiqueString("an_option", locale) })}
        </p>
      )}
      {props.show_price_breaks && product.price_tiers && product.price_tiers.length > 0 && (
        <OfferCards
          product={product}
          basePrice={basePrice}
          maxQty={needsVariant ? MAX_LINE_QUANTITY : Math.min(MAX_LINE_QUANTITY, stockLeftFor(product, chosenVariant))}
          qty={qty}
          setQty={setQty}
          locale={locale}
        />
      )}
      {props.show_quantity_picker && (
        <div data-buy-quantity="" className={cn("flex items-center gap-bk-sm", rtl && "flex-row-reverse")}>
          <span className="bk-caps font-label font-bold text-xs tracking-[0.2em] text-bk-ink-soft">
            {WORDS.quantity[locale]}
          </span>
          <div
            className="flex items-center bg-bk-surface-alt"
            style={{
              border:
                "var(--bk-border-thickness, 3px) solid var(--bk-ink, #1a1a1a)",
              borderRadius: "var(--bk-radius-input, 0.75rem)",
              boxShadow: "var(--bk-shadow-button, 2px 2px 0px 0px #1a1a1a)",
            }}
          >
            <button
              type="button"
              onClick={() => setQty((q) => Math.max(1, q - 1))}
              aria-label={WORDS.fewer[locale]}
              className="w-10 h-10 flex items-center justify-center"
              style={{ color: "var(--bk-ink, #1a1a1a)" }}
            >
              <MaterialIcon name="remove" />
            </button>
            <span
              className={`${productSoldBy(product) ? "min-w-10 px-1 whitespace-nowrap" : "w-10"} text-center font-display font-black text-lg`}
              style={{ color: "var(--bk-ink, #1a1a1a)" }}
            >
              {qtyLabel(product, qty, locale)}
            </span>
            <button
              type="button"
              onClick={() => setQty((q) => q + 1)}
              aria-label={WORDS.more[locale]}
              className="w-10 h-10 flex items-center justify-center"
              style={{ color: "var(--bk-ink, #1a1a1a)" }}
            >
              <MaterialIcon name="add" />
            </button>
          </div>
        </div>
      )}
      <div ref={inlineRef} data-buy-button="">
        <AddToCartButton bg="pink" size="lg" fullWidth onAdd={handleAdd} disabled={oos}>
          {face(primaryLabel)}
        </AddToCartButton>
      </div>
      <span role="status" className="sr-only">
        {saysAdded && boutiqueString("added", locale)}
      </span>
      {cartWords && (
        <StoreLink
          href="/cart"
          className="inline-flex min-h-11 items-center self-center px-3 font-bk-body text-base font-bold text-bk-ink underline underline-offset-4 [unicode-bidi:plaintext]"
        >
          {cartWords}
        </StoreLink>
      )}
      {note && (
        <p data-buy-note="" data-i18n-field="note_i18n" className={cn("flex items-center gap-1.5 font-bk-body text-[15px] leading-snug text-bk-ink", readingRowClass(locale), readingTextClass(locale))}>
          <MaterialIcon name="check" className="shrink-0 !text-xl text-bk-primary-text" />
          {note}
        </p>
      )}
      {whatsappButton}
    </div>
  );

  return (
    <>
      {/* One column with the photo and the title above it on a wide screen,
          not a button the width of the page. */}
      <section className="px-4 py-4">
        <div className="mx-auto max-w-xl">{ctaCluster}</div>
      </section>
      {pinned && (
        <div
          ref={barRef}
          data-bottom-bar=""
          data-buy-bar=""
          aria-hidden={inlineOnScreen || undefined}
          inert={inlineOnScreen || undefined}
          className={cn(
            "fixed bottom-0 inset-x-0 bg-bk-surface-alt/95 backdrop-blur p-bk-sm shadow-[0_-6px_0_0_rgba(26,26,26,0.06)]",
            SCREEN_BAR_LAYER,
            "transition-[transform,opacity] duration-bk-base motion-reduce:transition-none",
            inlineOnScreen && "pointer-events-none translate-y-full opacity-0",
          )}
          style={{
            borderTop:
              "var(--bk-border-thickness, 3px) solid var(--bk-ink, #1a1a1a)",
          }}
        >
          {props.bar_shows_product ? (
            <BarWithProduct
              photo={cartLine.image_url}
              name={chosenVariant?.name ?? product.name ?? ""}
              price={formatPrice(unitPrice * qty, locale)}
              cartWords={cartWords}
              locale={locale}
            >
              <AddToCartButton bg="pink" size="md" fullWidth onAdd={handleAdd} disabled={oos}>
                {face(primaryLabel)}
              </AddToCartButton>
            </BarWithProduct>
          ) : (
            // Full-width on mobile; a centered, contained CTA on desktop so the
            // add-to-cart stays reachable on long product pages without a giant
            // full-bleed slab.
            <div className="mx-auto sm:max-w-md">
              <AddToCartButton bg="pink" size="md" fullWidth onAdd={handleAdd} disabled={oos}>
                {face(
                  // One line in its own reading direction: loose in the button, the
                  // price came before the words in Arabic.
                  <span className="[unicode-bidi:plaintext]">
                    {primaryLabel} — <bdi>{formatPrice(unitPrice * qty, locale)}</bdi>
                  </span>,
                )}
              </AddToCartButton>
            </div>
          )}
        </div>
      )}
    </>
  );
}

/** The pinned bar that shows what it sells: the photo, the price and the name (once some are in the cart, the way there)
 *  on the reader's side, the button on the other. */
function BarWithProduct({
  photo,
  name,
  price,
  cartWords,
  locale,
  children,
}: {
  photo: string | null;
  name: string;
  price: string;
  cartWords: string | null;
  locale: LocaleCode;
  children: ReactNode;
}) {
  const what = cn("flex min-w-0 flex-1 items-center gap-bk-sm", readingRowClass(locale));
  const inside = (
    <>
      {photo && (
        <span className="relative h-12 w-12 shrink-0 overflow-hidden rounded-bk-input bg-bk-surface max-[339px]:hidden">
          <Image src={photo} alt="" fill sizes="48px" unoptimized={!isOptimizableImageHost(photo)} className="object-cover" />
        </span>
      )}
      <span className={cn("min-w-0 flex-1 [container-type:inline-size]", readingTextClass(locale))}>
        {/* As large as its room beside the button: the digits of the heaviest title faces are the widest. */}
        <bdi
          style={{ "--ems": nameWidth(price) } as CSSProperties}
          className="block whitespace-nowrap font-bk-display text-[length:min(18px,calc(100cqi/(var(--ems)*var(--bk-display-wide,1.15)*1.1)))] font-black leading-snug text-bk-ink"
        >
          {price}
        </bdi>
        <span
          className={cn(
            "block truncate font-bk-body text-xs [unicode-bidi:plaintext]",
            cartWords ? "font-bold text-bk-ink underline underline-offset-2" : "text-bk-ink-soft",
          )}
        >
          {cartWords ?? name}
        </span>
      </span>
    </>
  );
  return (
    <div data-bar-product="" className={cn("mx-auto flex max-w-6xl items-center gap-bk-sm", readingRowClass(locale))}>
      {cartWords ? (
        <StoreLink href="/cart" className={what}>
          {inside}
        </StoreLink>
      ) : (
        <div className={what}>{inside}</div>
      )}
      <div
        className={cn(
          "w-44 shrink-0 [&_button]:px-3 max-[389px]:w-36 max-[389px]:[&_button]:px-2 sm:w-72",
          // «بخە ناو سەبەتە» and the bag together are wider than the button of a small phone.
          locale === "ku" && "max-[389px]:[&_.material-symbols-outlined]:hidden",
        )}
      >
        {children}
      </div>
    </div>
  );
}
