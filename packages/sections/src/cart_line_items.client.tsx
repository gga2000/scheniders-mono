// =====================================================================
// Section — cart_line_items
// =====================================================================
// Cart line-item list. Reads cart items from `useCart()` and lets the
// shopper change quantities or remove items inline. Renders an empty
// state when the cart is empty. Owns the cart page's h1.
// =====================================================================
// Client half of `cart_line_items` — the component (hooks / browser APIs). The
// schema, defaults and registry entry live in `./cart_line_items.tsx` so the
// definition is server-safe; only this module ships to the browser.
// =====================================================================

"use client";

import Image from "next/image";
import type { ReactNode } from "react";
import { boxSummary, giftWrapPrice, resolveI18n } from "@scheniders/shared";
import type { CartItem, LocaleCode } from "@scheniders/shared";
import { CenteredSectionHeader, MaterialIcon } from "./helpers/primitives";
import { BoughtPhotos, photosOf } from "./helpers/bought-photos";
import { ChapterHeading } from "./helpers/chapter-heading";
import { formatPieces, formatPrice } from "./helpers/format";
import { useCart, useCartHydrated } from "./helpers/cart-store";
import { readingRowClass, readingTextClass, readsRtl } from "./helpers/reading";
import { PriceParts, SOFT_RECEIPT, dressAs, tileSizes } from "./helpers/soft-commerce";
import { QuantityNumber } from "./helpers/quantity-number";
import { SoftStepper, STEPPER_STRINGS } from "./helpers/soft-stepper";
import { cn, PRESSABLE } from "./helpers/utils";
import { EmptyCartState } from "./helpers/empty-cart";
import { Poster } from "./helpers/fit";
import { glide } from "./helpers/glide";
import { GiftWrapToggle } from "./helpers/gift-wrap-toggle.client";
import { useSay, useVoice } from "./helpers/voice";
import { VariantWords } from "./helpers/variant-words";
import type { LinePhotoSizes } from "./looks/types";
import type { ClientSectionContext } from "./_types";
import type { Props } from "./cart_line_items";
import { keepPlus } from "./helpers/product-name";

/** Chrome strings. Resolved through `resolveI18n` so Kurdish follows the
 *  storefront's ku → ar → en chain instead of an English-only `aria-label`. */
const STRINGS = {
  heading: { en: "Your cart", ar: "سلتك", ku: "سەبەتەکەت" },
  remove: { en: "Remove", ar: "شيل", ku: "لابردن" },
} as const;

/** «قطعتين بسلتك»: the pieces counted the way the order tracker counts them. */
function itemCountLine(count: number, locale: LocaleCode): string {
  const pieces = formatPieces(count, locale);
  if (locale === "ku") return `${pieces} لە سەبەتەکەتدا`;
  return locale === "en" ? `${pieces} in your cart` : `${pieces} بسلتك`;
}

/** The line-item row is the raised surface on the cart page: the kit's card
 *  surface. Never literal white — its text is ink, which is light on a dark kit. */
const RAISED_CARD_BG = "var(--bk-surface-alt, #ffffff)";

const INK_BORDER =
  "var(--bk-border-thickness, 3px) solid var(--bk-ink, #1a1a1a)";

export function CartLineItemsRender({
  props,
  ctx,
  pieces,
  scene,
  linePhotos,
}: {
  props: Props;
  ctx: ClientSectionContext;
  /** The look's cards for a few of the shop's pieces, while the cart is empty. */
  pieces?: ReactNode;
  /** What the look puts beside the lines. */
  scene?: ReactNode;
  /** Of a look that does not lay the lines out in tiles. */
  linePhotos?: LinePhotoSizes;
}) {
  const locale = ctx.runtime.locale;
  const voice = useVoice();
  const say = useSay(locale);
  const items = useCart((s) => s.items);
  const updateQuantity = useCart((s) => s.updateQuantity);
  const removeItem = useCart((s) => s.removeItem);
  const setGiftWrap = useCart((s) => s.setGiftWrap);
  // Gift wrap per line, only while the store wraps. A box line has its own
  // key and is never wrapped here.
  const wrapPrice = giftWrapPrice(ctx.tenant.store_config_v2?.commerce?.gift_wrap);
  const wrapToggle = (item: CartItem) =>
    wrapPrice !== null && !(item.box_pieces && item.box_pieces.length > 0) ? (
      <GiftWrapToggle
        on={item.gift_wrap === true}
        onToggle={() => setGiftWrap(item.product_id, item.variant_id, item.line_key, item.gift_wrap === true ? null : wrapPrice)}
        wrapPrice={wrapPrice}
        locale={locale}
        testId="cart"
        className="mt-2 py-2"
      />
    ) : null;
  const heading = resolveI18n(props.heading_i18n, locale) || say(STRINGS.heading);
  const emptyMessage = resolveI18n(props.empty_state_message_i18n, locale);

  if (props.style === "soft") {
    const dressed = props.look_id !== undefined;
    /** A look's tiles glide into the room of a piece that leaves. When the
     *  last one goes, the page is another one, seen from its top. */
    const top = items.length === 1 ? () => window.scrollTo(0, 0) : undefined;
    const leaves = (gone: boolean, change: () => void) => (dressed && gone ? glide(change, top) : change());
    return (
      <SoftCartLines
        items={items}
        locale={locale}
        heading={heading}
        emptyMessage={emptyMessage}
        showThumbnails={props.show_thumbnails}
        large={props.photo_size === "large"}
        dressed={dressed}
        pieces={pieces}
        scene={scene}
        linePhotos={linePhotos}
        onQuantity={(item, qty) => leaves(qty < 1, () => updateQuantity(item.product_id, item.variant_id, qty, item.line_key))}
        onRemove={(item) => leaves(true, () => removeItem(item.product_id, item.variant_id, item.line_key))}
        wrapToggle={wrapToggle}
      />
    );
  }

  if (items.length === 0) {
    return <EmptyCartState message={emptyMessage} locale={locale} />;
  }

  const itemCount = items.reduce((n, i) => n + i.quantity, 0);

  return (
    <section className="px-4 py-bk-section-dense">
      <CenteredSectionHeader
        as="h1"
        align="reading"
        locale={locale}
        title={heading}
        subtitle={voice(itemCountLine(itemCount, locale))}
        className="mb-bk-md"
      />
      <ul className="space-y-bk-sm">
        {items.map((item) => {
          const lineTotal = item.price * item.quantity;
          return (
            <li
              key={`${item.product_id}-${item.variant_id ?? "default"}-${item.line_key ?? ""}`}
              className={cn("p-bk-sm flex gap-bk-sm items-center", readingRowClass(locale))}
              style={{
                backgroundColor: RAISED_CARD_BG,
                border: INK_BORDER,
                borderRadius: "var(--bk-radius-card, 1rem)",
                boxShadow: "var(--bk-shadow-button, 2px 2px 0px 0px #1a1a1a)",
              }}
            >
              {props.show_thumbnails && (
                <div
                  className="relative w-16 h-16 overflow-hidden shrink-0"
                  style={{
                    backgroundColor: "var(--bk-surface-alt, #f7f4ee)",
                    border: INK_BORDER,
                    borderRadius: "var(--bk-radius-input, 0.75rem)",
                  }}
                >
                  {item.image_url ? (
                    // Cart thumbnails are Supabase-hosted product images, so
                    // Next's optimizer can transcode them.
                    <Image
                      src={item.image_url}
                      alt=""
                      fill
                      sizes="64px"
                      className="object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center">
                      <MaterialIcon
                        name="image"
                        className="text-2xl text-bk-ink-faint"
                      />
                    </div>
                  )}
                </div>
              )}
              <div className={cn("flex-1 min-w-0", readingTextClass(locale))}>
                <p className="font-display font-black text-sm leading-tight line-clamp-2 text-bk-ink">
                  {keepPlus(item.name)}
                </p>
                {item.variant_name && (
                  <p className="font-label text-xs text-bk-ink-soft truncate">
                    {item.variant_name}
                  </p>
                )}
                {item.box_pieces && item.box_pieces.length > 0 && (
                  <p data-cart-box className="font-label text-xs leading-snug text-bk-ink-soft">
                    {boxSummary(item.box_pieces)}
                  </p>
                )}
                <p className="mt-bk-2xs font-display font-black text-sm tabular-nums text-bk-primary-text">
                  <bdi>{formatPrice(lineTotal, locale)}</bdi>
                </p>
                {wrapToggle(item)}
              </div>
              <div className={cn("flex flex-col gap-bk-xs", readsRtl(locale) ? "items-start" : "items-end")}>
                <div
                  role="group"
                  aria-label={resolveI18n(STEPPER_STRINGS.quantity, locale)}
                  className="flex items-center"
                  style={{
                    backgroundColor: "var(--bk-surface, #ffffff)",
                    border: INK_BORDER,
                    borderRadius: "var(--bk-radius-input, 0.5rem)",
                  }}
                >
                  {/* 44px targets: the stepper is the most-tapped control on
                      a phone cart and 28px buttons missed constantly. */}
                  <button
                    type="button"
                    onClick={() =>
                      updateQuantity(
                        item.product_id,
                        item.variant_id,
                        item.quantity - 1,
                        item.line_key,
                      )
                    }
                    aria-label={resolveI18n(STEPPER_STRINGS.decrease, locale)}
                    className={cn("min-w-11 min-h-11 flex items-center justify-center", PRESSABLE)}
                  >
                    <MaterialIcon name="remove" className="text-base" />
                  </button>
                  <span
                    aria-live="polite"
                    className="min-w-7 text-center font-display font-black text-sm tabular-nums"
                  >
                    <QuantityNumber value={item.quantity} />
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      updateQuantity(
                        item.product_id,
                        item.variant_id,
                        item.quantity + 1,
                        item.line_key,
                      )
                    }
                    aria-label={resolveI18n(STEPPER_STRINGS.increase, locale)}
                    className={cn("min-w-11 min-h-11 flex items-center justify-center", PRESSABLE)}
                  >
                    <MaterialIcon name="add" className="text-base" />
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => removeItem(item.product_id, item.variant_id, item.line_key)}
                  className="min-h-11 px-1 font-label font-bold text-xs bk-caps tracking-[0.15em] text-bk-ink-soft hover:text-bk-primary"
                >
                  {say(STRINGS.remove)}
                </button>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** style "soft" (slice 1h): one hairline list in the express receipt's
 *  grammar. Each row reads from the right in Arabic (photo, name, then the
 *  stepper at the far end); the name wraps to two lines instead of an
 *  ellipsis; the line total is ink (D4: yellow is only the order action). */
function SoftCartLines({
  items,
  locale,
  heading,
  emptyMessage,
  showThumbnails,
  large,
  dressed,
  pieces,
  scene,
  linePhotos,
  onQuantity,
  onRemove,
  wrapToggle,
}: {
  items: CartItem[];
  locale: LocaleCode;
  heading: string;
  emptyMessage: string;
  showThumbnails: boolean;
  /** Each product as a tall print, its name in the display face. */
  large: boolean;
  /** A look lays the list out (looks/order-pages): the photos are its tiles. */
  dressed: boolean;
  /** What stands beside an empty cart. */
  pieces?: ReactNode;
  /** What the look puts beside a filled one. */
  scene?: ReactNode;
  linePhotos?: LinePhotoSizes;
  onQuantity: (item: CartItem, qty: number) => void;
  onRemove: (item: CartItem) => void;
  wrapToggle: (item: CartItem) => ReactNode;
}) {
  const rtl = readsRtl(locale);
  const voice = useVoice();
  const say = useSay(locale);
  const cartLoaded = useCartHydrated();
  // The large rows sit under a scene of their own, and a look's cart fills the
  // screen, so the page waits for the saved cart before it calls it empty.
  if (items.length === 0 && (cartLoaded || !(large || dressed))) {
    return <EmptyCartState message={emptyMessage} locale={locale} soft dressed={dressed} pieces={pieces} />;
  }
  const itemCount = items.reduce((n, i) => n + i.quantity, 0);
  const photoSizes = (i: number): string => {
    if (!dressed) return large ? "(min-width:640px) 144px, 112px" : "64px";
    if (!linePhotos) return tileSizes(items.length);
    return items.length === 1 ? linePhotos.alone : i === 0 ? linePhotos.first : linePhotos.rest;
  };
  const row = large
    ? cn("grid gap-x-4", showThumbnails && "grid-cols-[7rem_minmax(0,1fr)] sm:grid-cols-[9rem_minmax(0,1fr)] sm:gap-x-6", rtl && "[direction:rtl]")
    : cn("flex items-center gap-3 py-3", rtl && "flex-row-reverse");
  return (
    <section className="px-4 py-bk-section-dense" data-cart-style="soft" {...(dressed && dressAs("cart", locale))}>
      <ChapterHeading
        as="h1"
        locale={locale}
        title={dressed ? <Poster text={heading} perLine={5} /> : heading}
        sub={itemCount > 0 ? voice(itemCountLine(itemCount, locale)) : undefined}
      />
      {scene && <BoughtPhotos value={photosOf(items)}>{scene}</BoughtPhotos>}
      <ul className={large ? "flex flex-col gap-6 sm:gap-8" : cn(SOFT_RECEIPT, "divide-y divide-bk-divider px-3")}>
        {items.map((item, i) => (
          <li key={`${item.product_id}-${item.variant_id ?? "default"}-${item.line_key ?? ""}`}>
            <div className={row}>
              {showThumbnails && (
                <div
                  className={cn(
                    "relative",
                    large ? "row-span-2 aspect-[4/5] self-start" : "h-16 w-16 shrink-0",
                    "overflow-hidden",
                    large ? "rounded-[1.1rem]" : "rounded-bk-input",
                    "bg-bk-surface-alt",
                  )}
                >
                  {item.image_url ? (
                    // In a look a photo can take another place, and its sharper
                    // file, while it is on the screen: drawn at once, or it blinks.
                    <Image src={item.image_url} alt="" fill sizes={photoSizes(i)} decoding={dressed ? "sync" : "async"} className="object-cover" />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center">
                      <MaterialIcon name="image" className="text-2xl text-bk-ink-faint" />
                    </div>
                  )}
                </div>
              )}
              <div className={cn("min-w-0 flex-1", rtl ? "text-right" : "text-left")}>
                <p
                  className={cn(
                    large
                      ? cn("text-pretty font-bk-display font-extrabold leading-[1.15]", item.name.length > 32 ? "text-xl sm:text-2xl" : "text-2xl sm:text-[1.9rem]")
                      : "line-clamp-2 font-bk-body text-[15px] font-bold leading-snug",
                    "text-bk-ink",
                  )}
                  dir={large ? "auto" : undefined}
                  data-cart-line-name=""
                >
                  {keepPlus(item.name)}
                </p>
                {item.variant_name && (
                  <p data-cart-variant={dressed ? "" : undefined} className="font-bk-body text-xs text-bk-ink-soft">
                    {dressed ? <VariantWords name={item.variant_name} /> : item.variant_name}
                  </p>
                )}
                {item.box_pieces && item.box_pieces.length > 0 && (
                  <p data-cart-box className="font-bk-body text-xs leading-snug text-bk-ink-soft">
                    {boxSummary(item.box_pieces)}
                  </p>
                )}
                <p className={cn("mt-1 font-bk-display", large ? "text-lg sm:text-xl" : "text-base", "font-black tabular-nums text-bk-ink")}>
                  {dressed ? <PriceParts amount={item.price * item.quantity} locale={locale} /> : <bdi>{formatPrice(item.price * item.quantity, locale)}</bdi>}
                </p>
              </div>
              <div className={large ? "flex items-center justify-between gap-2 self-end sm:justify-start sm:gap-4" : cn("flex shrink-0 flex-col gap-1", rtl ? "items-start" : "items-end")}>
                <SoftStepper value={item.quantity} onChange={(qty) => onQuantity(item, qty)} locale={locale} className={large ? "[direction:ltr]" : undefined} />
                <button
                  type="button"
                  onClick={() => onRemove(item)}
                  className="min-h-11 px-1 font-bk-body text-xs font-semibold text-bk-ink-soft underline-offset-2 hover:text-bk-ink hover:underline"
                >
                  {say(STRINGS.remove)}
                </button>
              </div>
            </div>
            <WrapRow toggle={wrapToggle(item)} />
          </li>
        ))}
      </ul>
    </section>
  );
}

/** The soft list's wrap switch sits under the row, inside the same hairline. */
function WrapRow({ toggle }: { toggle: ReactNode }) {
  if (!toggle) return null;
  return <div className="pb-3">{toggle}</div>;
}
