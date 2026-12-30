// =====================================================================
// Section — checkout_order_summary
// =====================================================================
// Right-rail order summary for the checkout page. Lists line items
// (compact), shows subtotal / delivery / total, and sticks to the
// viewport on desktop. Reads the cart from `useCart()`.
// =====================================================================
// Client half of `checkout_order_summary` — the component (hooks / browser APIs). The
// schema, defaults and registry entry live in `./checkout_order_summary.tsx` so the
// definition is server-safe; only this module ships to the browser.
// =====================================================================

"use client";

import { codeOfferOn, offerBasket, offerDiscount } from "./helpers/offer-basket";
import Image from "next/image";
import type { ReactNode } from "react";
import {
  resolveI18n,
  computeDiscount,
  computeBundleDiscounts,
  quoteDelivery,
  resolveGovernorate,
  stackDiscounts,
} from "@scheniders/shared";
import type { CartItem, DeliveryQuote, StoreConfigV2, LocaleCode } from "@scheniders/shared";
import { CenteredSectionHeader, MaterialIcon } from "./helpers/primitives";
import { BoughtPhotos, photosOf } from "./helpers/bought-photos";
import { ChapterHeading } from "./helpers/chapter-heading";
import { formatPrice } from "./helpers/format";
import { useCart, useCartHydrated } from "./helpers/cart-store";
import { useCheckoutReceipt } from "./helpers/checkout-receipt";
import { readingRowClass, readingTextClass, readsRtl } from "./helpers/reading";
import { PriceParts, ReceiptRow, SOFT_RECEIPT, dressAs, tileSizes } from "./helpers/soft-commerce";
import { cn } from "./helpers/utils";
import { VariantWords } from "./helpers/variant-words";
import { useVoice } from "./helpers/voice";
import { cs, deliveryRangeText } from "./cart_checkout.strings";
import { withCurrentCheckoutSummaryCopy } from "./checkout_order_summary.copy";
import type { ClientSectionContext } from "./_types";
import type { Props } from "./checkout_order_summary";
import { keepPlus } from "./helpers/product-name";

const INK_BORDER =
  "var(--bk-border-thickness, 3px) solid var(--bk-ink, #1a1a1a)";
const DASHED_DIVIDER =
  "var(--bk-border-thickness, 3px) dashed var(--bk-divider, rgb(26 26 26 / 0.15))";

/** Two boxes of one product, or a wrapped piece beside a plain one, are two lines. */
const lineId = (item: CartItem): string => `${item.product_id}-${item.variant_id ?? "default"}-${item.line_key ?? ""}`;

export function CheckoutOrderSummaryRender({
  props: stored,
  ctx,
  scene,
}: {
  props: Props;
  ctx: ClientSectionContext;
  /** What the look puts beside the lines. */
  scene?: ReactNode;
}) {
  // A store keeps the note it was seeded with; the old one reads as today's
  // words, the merchant's own as written (checkout_order_summary.copy).
  const props = withCurrentCheckoutSummaryCopy(stored);
  const locale = ctx.runtime.locale;
  const voice = useVoice();
  const cartItems = useCart((s) => s.items);
  const cartLoaded = useCartHydrated();
  // What only the order form knows, so both name one total (checkout-receipt).
  const { placed, agreed, referral: referralAmount, points: pointsAmount, credit: creditAmount } = useCheckoutReceipt();
  const items = placed ?? cartItems;
  const subtotal = items.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const governorate = useCart((s) => s.governorate);
  const storedCoupon = useCart((s) => s.coupon);
  // While the offer the shopper's own code opens is on, an older typed code
  // steps aside: the two never add up, and the checkout holds the same rule.
  const coupon = codeOfferOn(ctx.tenant) ? null : storedCoupon;
  const couponCode = coupon?.code ?? null;
  const heading = resolveI18n(props.heading_i18n, locale);
  const codNote = resolveI18n(props.cod_note_i18n, locale);

  // R2b: the governorate is broadcast by the checkout form via the cart store,
  // so this summary shows the SAME per-governorate fee as the form's CTA (and
  // what the server records). Before one is picked: the fee every governorate
  // pays for this basket, else the range and a total before delivery
  // (quoteDelivery, the cart's rule).
  const commerce = (
    ctx.tenant as { store_config_v2?: StoreConfigV2 | null } | undefined
  )?.store_config_v2?.commerce;
  const delivery: DeliveryQuote = agreed
    ? { known: true, fee_iqd: agreed.deliveryFee }
    : quoteDelivery(
        commerce,
        { subtotalIqd: subtotal, itemCount: items.length, offers: offerBasket(ctx.tenant, items) },
        governorate ? resolveGovernorate(governorate)?.code : null,
      );
  const discount = computeDiscount(subtotal, couponCode, coupon ? [coupon] : null);
  const couponAmount = discount?.amount_iqd ?? 0;
  const bundleAmount = computeBundleDiscounts(
    items,
    commerce?.bundles,
  ).total_amount_iqd;
  // The shop's offer the cart meets ("10% off from 50,000"), its own row,
  // for the governorate the form picked. Stacked as the checkout stacks
  // them: offer, coupon, bundle.
  const [offerAmount, couponApplied, bundleApplied] = stackDiscounts(subtotal, [
    offerDiscount(ctx.tenant, items, governorate).amount,
    couponAmount,
    bundleAmount,
  ]).applied;
  const discountAmount = couponApplied + bundleApplied;
  const total = agreed
    ? agreed.total
    : subtotal - offerAmount - discountAmount - referralAmount - pointsAmount - creditAmount + (delivery.known ? delivery.fee_iqd : 0);

  // The checkout form shows the empty-cart state (with its way back to the
  // catalogue) once the saved cart has loaded empty; a second "empty" card
  // beside it would only repeat it.
  if (cartLoaded && items.length === 0) return null;
  const line = cn("flex justify-between", readingRowClass(locale));

  if (props.style === "soft") {
    return (
      <SoftOrderSummary
        locale={locale}
        heading={heading}
        codNote={codNote}
        sticky={props.sticky}
        showThumbnails={props.show_thumbnails}
        items={items}
        subtotal={subtotal}
        delivery={delivery}
        offerAmount={offerAmount}
        discountAmount={discountAmount}
        discountCode={discount?.code ?? null}
        referralAmount={referralAmount}
        pointsAmount={pointsAmount}
        creditAmount={creditAmount}
        total={total}
        dressed={props.look_id !== undefined}
        scene={scene}
      />
    );
  }

  return (
    <section className="px-4 py-bk-section-dense">
      <div className={props.sticky ? "lg:sticky lg:top-24" : undefined}>
        {/* The recap sits on the alt surface so the form card beside it reads
            as the raised, primary element on the checkout page. */}
        <div
          className="p-bk-lg sm:p-bk-xl"
          style={{
            backgroundColor: "var(--bk-surface-alt, #f7f4ee)",
            color: "var(--bk-ink, #1a1a1a)",
            border: INK_BORDER,
            borderRadius: "var(--bk-radius-card, 1rem)",
          }}
        >
          <CenteredSectionHeader
            as="h2"
            align="reading"
            locale={locale}
            title={heading}
            titleField="heading_i18n"
            className="mb-bk-md"
          />

          {items.length === 0 ? (
            <p className="font-body text-sm text-bk-ink-soft">
              {voice(cs("emptyCart", locale))}
            </p>
          ) : (
            <ul className="space-y-bk-sm mb-bk-md">
              {items.map((item) => (
                <li
                  key={lineId(item)}
                  className={cn("flex items-center gap-bk-sm", readingRowClass(locale))}
                >
                  {props.show_thumbnails && (
                    <div
                      className="relative w-12 h-12 overflow-hidden shrink-0"
                      style={{
                        backgroundColor: "var(--bk-surface, #ffffff)",
                        border: INK_BORDER,
                        borderRadius: "var(--bk-radius-input, 0.75rem)",
                      }}
                    >
                      {item.image_url ? (
                        // Supabase-hosted product thumbnails — Next's optimizer
                        // can transcode them.
                        <Image
                          src={item.image_url}
                          alt=""
                          fill
                          sizes="48px"
                          className="object-cover"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-bk-ink-faint">
                          <MaterialIcon name="image" className="text-lg" />
                        </div>
                      )}
                    </div>
                  )}
                  <div className={cn("flex-1 min-w-0", readingTextClass(locale))}>
                    <p className="font-display font-black text-sm leading-snug line-clamp-2 text-bk-ink">
                      {keepPlus(item.name)}
                    </p>
                    <p className="font-label text-xs tabular-nums text-bk-ink-soft">
                      {cs("lineQuantity", locale, { count: item.quantity })}
                      {item.variant_name ? ` · ${item.variant_name}` : ""}
                    </p>
                  </div>
                  <span className="font-display font-black text-sm tabular-nums shrink-0 text-bk-ink">
                    <bdi>{formatPrice(item.price * item.quantity, locale)}</bdi>
                  </span>
                </li>
              ))}
            </ul>
          )}

          <dl
            className="space-y-bk-xs font-body text-sm tabular-nums pt-bk-sm"
            style={{ borderTop: DASHED_DIVIDER }}
          >
            <div className={line}>
              <dt className="text-bk-ink-soft">
                {cs("subtotal", locale)}
              </dt>
              <dd className="font-display font-black text-bk-ink">
                <bdi>{formatPrice(subtotal, locale)}</bdi>
              </dd>
            </div>
            <div className={line} data-receipt-line="delivery">
              <dt className="text-bk-ink-soft">{cs("delivery", locale)}</dt>
              <dd className="font-display font-black text-bk-ink">
                {!delivery.known ? (
                  <bdi>{deliveryRangeText(delivery.range, locale)}</bdi>
                ) : delivery.fee_iqd === 0 ? (
                  cs("deliveryFree", locale)
                ) : (
                  <bdi>{formatPrice(delivery.fee_iqd, locale)}</bdi>
                )}
              </dd>
            </div>
            {!delivery.known && (
              <div className={cn("-mt-1 text-xs text-bk-ink-soft", readingTextClass(locale))} data-delivery-note>
                {cs("deliveryVaries", locale)}
              </div>
            )}
            {offerAmount > 0 && (
              <div className={line} data-offer-discount>
                <dt className="text-bk-ink-soft">{cs("offerDiscount", locale)}</dt>
                <dd className="font-display font-black text-bk-success">
                  <bdi>−{formatPrice(offerAmount, locale)}</bdi>
                </dd>
              </div>
            )}
            {discountAmount > 0 && (
              <div className={line} data-receipt-line="discount">
                <dt className="text-bk-ink-soft">
                  {cs("discount", locale)}
                  {discount ? ` (${discount.code})` : ""}
                </dt>
                <dd className="font-display font-black text-bk-success">
                  <bdi>−{formatPrice(discountAmount, locale)}</bdi>
                </dd>
              </div>
            )}
            {referralAmount > 0 && (
              <div className={line} data-receipt-line="referral">
                <dt className="text-bk-ink-soft">{voice(cs("friendCode", locale))}</dt>
                <dd className="font-display font-black text-bk-success">
                  <bdi>−{formatPrice(referralAmount, locale)}</bdi>
                </dd>
              </div>
            )}
            {pointsAmount > 0 && (
              <div className={line} data-receipt-line="points">
                <dt className="text-bk-ink-soft">{voice(cs("yourPoints", locale))}</dt>
                <dd className="font-display font-black text-bk-success">
                  <bdi>−{formatPrice(pointsAmount, locale)}</bdi>
                </dd>
              </div>
            )}
            {creditAmount > 0 && (
              <div className={line} data-sorry-credit>
                <dt className="text-bk-ink-soft">{voice(cs("credit", locale))}</dt>
                <dd className="font-display font-black text-bk-success">
                  <bdi>−{formatPrice(creditAmount, locale)}</bdi>
                </dd>
              </div>
            )}
            <div
              className={cn(line, "pt-bk-xs")}
              style={{ borderTop: DASHED_DIVIDER }}
            >
              <dt className="font-display font-black bk-caps text-bk-ink">
                {cs("total", locale)}
                {!delivery.known && (
                  <span className="ms-1 font-body text-xs font-normal normal-case text-bk-ink-soft">
                    {cs("totalBeforeDelivery", locale)}
                  </span>
                )}
              </dt>
              <dd className="font-display font-black text-xl text-bk-primary-text">
                <bdi>{formatPrice(total, locale)}</bdi>
              </dd>
            </div>
          </dl>

          {codNote && (
            <p
              className={cn("mt-bk-md flex items-center gap-2 font-body text-xs text-bk-ink-soft", readingRowClass(locale))}
            >
              <MaterialIcon
                name="verified"
                className="text-lg text-bk-success"
              />
              <span data-i18n-field="cod_note_i18n">{codNote}</span>
            </p>
          )}
        </div>
      </div>
    </section>
  );
}

/** style "soft" (slice 1h): the express receipt with the cart's lines. */
function SoftOrderSummary({
  locale,
  heading,
  codNote,
  sticky,
  showThumbnails,
  items,
  subtotal,
  delivery,
  offerAmount,
  discountAmount,
  discountCode,
  referralAmount,
  pointsAmount,
  creditAmount,
  total,
  dressed,
  scene,
}: {
  locale: LocaleCode;
  heading: string;
  codNote: string;
  sticky: boolean;
  showThumbnails: boolean;
  items: CartItem[];
  subtotal: number;
  delivery: DeliveryQuote;
  /** The shop's offer the cart met, shown on its own row. */
  offerAmount: number;
  discountAmount: number;
  discountCode: string | null;
  referralAmount: number;
  pointsAmount: number;
  creditAmount: number;
  total: number;
  /** A look lays the summary out (looks/order-pages): its photos are tiles. */
  dressed: boolean;
  /** What the look puts beside the lines. */
  scene?: ReactNode;
}) {
  const rtl = readsRtl(locale);
  const voice = useVoice();
  // The caller draws nothing for an empty cart, so no lines here means the
  // saved cart is still being read: a look keeps the zeros out of sight.
  const waiting = items.length === 0;
  return (
    <section
      className="px-4 py-bk-section-dense"
      data-checkout-style="soft"
      {...(dressed && dressAs("order", locale, waiting))}
    >
      <div className={sticky ? "lg:sticky lg:top-24" : undefined}>
        <ChapterHeading locale={locale} title={heading} titleField="heading_i18n" />
        {scene && <BoughtPhotos value={photosOf(items)}>{scene}</BoughtPhotos>}
        <div className={cn(SOFT_RECEIPT, "divide-y divide-dashed divide-bk-divider px-4")}>
          {waiting && !dressed ? (
            <p className={cn("py-3 font-bk-body text-sm text-bk-ink-soft", rtl ? "text-right" : "text-left")}>
              {voice(cs("emptyCart", locale))}
            </p>
          ) : (
            <ul className="divide-y divide-bk-divider">
              {items.map((item) => (
                <li key={lineId(item)}>
                  <div className={cn("flex items-center gap-3 py-3", rtl && "flex-row-reverse")}>
                    {showThumbnails && (
                      <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-bk-input bg-bk-surface-alt">
                        {item.image_url ? (
                          <Image src={item.image_url} alt="" fill sizes={dressed ? tileSizes(items.length) : "48px"} className="object-cover" />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center text-bk-ink-faint">
                            <MaterialIcon name="image" className="text-lg" />
                          </div>
                        )}
                      </div>
                    )}
                    <div className={cn("min-w-0 flex-1", rtl ? "text-right" : "text-left")}>
                      <p className="line-clamp-2 font-bk-body text-sm font-bold leading-snug text-bk-ink">{keepPlus(item.name)}</p>
                      <p className="font-bk-body text-xs tabular-nums text-bk-ink-soft" data-line-facts={dressed ? "" : undefined}>
                        {dressed ? (
                          <span data-line-count={item.quantity}>{cs("lineQuantity", locale, { count: item.quantity })}</span>
                        ) : (
                          cs("lineQuantity", locale, { count: item.quantity })
                        )}
                        {item.variant_name && (dressed ? <VariantWords name={item.variant_name} before=" · " /> : ` · ${item.variant_name}`)}
                      </p>
                    </div>
                    <span className="shrink-0 whitespace-nowrap font-bk-body text-sm font-bold tabular-nums text-bk-ink">
                      {dressed ? <PriceParts amount={item.price * item.quantity} locale={locale} /> : <bdi>{formatPrice(item.price * item.quantity, locale)}</bdi>}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          )}
          <div>
            <ReceiptRow rtl={rtl} label={cs("subtotal", locale)} value={<bdi>{formatPrice(subtotal, locale)}</bdi>} />
            <ReceiptRow
              rtl={rtl}
              line="delivery"
              label={cs("delivery", locale)}
              value={
                !delivery.known ? (
                  <bdi>{deliveryRangeText(delivery.range, locale)}</bdi>
                ) : delivery.fee_iqd === 0 ? (
                  cs("deliveryFree", locale)
                ) : (
                  <bdi>{formatPrice(delivery.fee_iqd, locale)}</bdi>
                )
              }
            />
            {!delivery.known && (
              <p
                className={cn("-mt-1 pb-2 font-bk-body text-xs text-bk-ink-soft", rtl ? "text-right" : "text-left")}
                data-delivery-note
              >
                {cs("deliveryVaries", locale)}
              </p>
            )}
            {offerAmount > 0 && (
              <ReceiptRow
                rtl={rtl}
                label={cs("offerDiscount", locale)}
                value={<bdi>−{formatPrice(offerAmount, locale)}</bdi>}
              />
            )}
            {discountAmount > 0 && (
              <ReceiptRow
                rtl={rtl}
                line="discount"
                label={cs("discount", locale)}
                note={discountCode ?? undefined}
                value={<bdi>−{formatPrice(discountAmount, locale)}</bdi>}
              />
            )}
            {referralAmount > 0 && (
              <ReceiptRow
                rtl={rtl}
                line="referral"
                label={voice(cs("friendCode", locale))}
                value={<bdi>−{formatPrice(referralAmount, locale)}</bdi>}
              />
            )}
            {pointsAmount > 0 && (
              <ReceiptRow
                rtl={rtl}
                line="points"
                label={voice(cs("yourPoints", locale))}
                value={<bdi>−{formatPrice(pointsAmount, locale)}</bdi>}
              />
            )}
            {creditAmount > 0 && (
              <ReceiptRow rtl={rtl} label={voice(cs("credit", locale))} value={<bdi>−{formatPrice(creditAmount, locale)}</bdi>} />
            )}
          </div>
          <ReceiptRow
            rtl={rtl}
            strong
            label={cs("total", locale)}
            note={delivery.known ? undefined : cs("totalBeforeDelivery", locale)}
            value={<bdi>{formatPrice(total, locale)}</bdi>}
          />
        </div>
        {codNote && (
          <p
            className={cn(
              "mt-bk-sm flex items-center gap-2 font-bk-body text-[13px] text-bk-ink-soft",
              rtl && "flex-row-reverse text-right",
            )}
          >
            <MaterialIcon name="verified" className="shrink-0 text-lg text-bk-ink" />
            <span data-i18n-field="cod_note_i18n">{codNote}</span>
          </p>
        )}
      </div>
    </section>
  );
}
