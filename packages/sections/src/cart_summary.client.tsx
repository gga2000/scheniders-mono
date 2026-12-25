// =====================================================================
// Section — cart_summary
// =====================================================================
// Subtotal + delivery + total panel for the cart page, plus the
// checkout CTA and optional promo-code input. Reads the cart from
// `useCart()`. When the cart is empty we still render the heading so
// the page has structure — the checkout CTA becomes a disabled button
// (never a link that goes nowhere).
// =====================================================================
// Client half of `cart_summary` — the component (hooks / browser APIs). The
// schema, defaults and registry entry live in `./cart_summary.tsx` so the
// definition is server-safe; only this module ships to the browser.
// =====================================================================

"use client";

import { applyStoreCode, removeStoreCode } from "./helpers/store-code";
import { codeOfferOn, liveOffersOf, offerBasket, offerDiscount } from "./helpers/offer-basket";
import { useState } from "react";
import {
  resolveI18n,
  computeDiscount,
  computeBundleDiscounts,
  quoteDelivery,
  summarizeDelivery,
  formatHours,
  stackDiscounts,
} from "@scheniders/shared";
import type { DeliveryQuote, DiscountCode, StoreConfigV2 } from "@scheniders/shared";
import type { LocaleCode } from "@scheniders/shared";
import { CenteredSectionHeader, ChunkyButton, ChunkyLink, WhatsAppButton } from "./helpers/primitives";
import { ChapterHeading } from "./helpers/chapter-heading";
import { useStoreBase } from "./helpers/store-context";
import { formatPrice } from "./helpers/format";
import { useCart, useCartHydrated } from "./helpers/cart-store";
import { readingRowClass, readingTextClass, readsRtl } from "./helpers/reading";
import {
  PriceParts,
  ReceiptRow,
  SOFT_FIELD,
  SOFT_PRIMARY,
  SOFT_RECEIPT,
  SoftPrimaryBody,
  SoftWhatsappLink,
  dressAs,
} from "./helpers/soft-commerce";
import { FIELD_BORDER, cn } from "./helpers/utils";
import { whatsappCartLink } from "./helpers/whatsapp";
import { cs, deliveryRangeText } from "./cart_checkout.strings";
import type { ClientSectionContext } from "./_types";
import type { Props } from "./cart_summary";

/** The summary panel is the raised surface on the cart page: the kit's card
 *  surface. Never literal white — its text is ink, which is light on a dark kit. */
const RAISED_CARD_BG = "var(--bk-surface-alt, #ffffff)";

const INK_BORDER =
  "var(--bk-border-thickness, 3px) solid var(--bk-ink, #1a1a1a)";
const DASHED_DIVIDER =
  "var(--bk-border-thickness, 3px) dashed var(--bk-divider, rgb(26 26 26 / 0.15))";

export function CartSummaryRender({
  props,
  ctx,
}: {
  props: Props;
  ctx: ClientSectionContext;
}) {
  const locale = ctx.runtime.locale;
  const t = locale !== "en";
  const base = useStoreBase();
  const items = useCart((s) => s.items);
  const cartLoaded = useCartHydrated();
  const subtotal = useCart((s) => s.getTotal());
  const storedCoupon = useCart((s) => s.coupon);
  // While the offer the shopper's own code opens is on, an older typed code
  // steps aside: the two never add up, and the checkout holds the same rule.
  const keyOn = codeOfferOn(ctx.tenant);
  const coupon = keyOn ? null : storedCoupon;
  const couponCode = coupon?.code ?? null;
  const setCoupon = useCart((s) => s.setCoupon);
  const tenantId = ctx.tenant.id;
  const heading = resolveI18n(props.heading_i18n, locale);
  const checkoutLabel = resolveI18n(props.checkout_label_i18n, locale);
  const [promoCode, setPromoCode] = useState((keyOn ? liveOffersOf(ctx.tenant)?.key?.code : couponCode) ?? "");
  const [promoStatus, setPromoStatus] = useState<
    "idle" | "applied" | "invalid"
  >(keyOn || couponCode ? "applied" : "idle");

  const empty = items.length === 0;
  const line = cn("flex justify-between", readingRowClass(locale));
  const commerce = (
    ctx.tenant as { store_config_v2?: StoreConfigV2 | null } | undefined
  )?.store_config_v2?.commerce;
  // No governorate on the cart page: the fee every governorate pays for this
  // basket, «مجاني» only when every one is free; else the range they span,
  // and the total before delivery. The checkout prices the chosen
  // governorate by the same rule (quoteDelivery), the shipping policy too.
  const basket = { subtotalIqd: subtotal, itemCount: items.length, offers: offerBasket(ctx.tenant, items) };
  const delivery = quoteDelivery(commerce, basket, null);
  // A delivery time only when the merchant set one for every governorate.
  const eta = summarizeDelivery(commerce, basket).eta_hours;
  // Discount: a client-side PREVIEW of the applied coupon (the server
  // re-validates + records the authoritative amount at checkout).
  const discount = computeDiscount(subtotal, couponCode, coupon ? [coupon] : null);
  const couponAmount = discount?.amount_iqd ?? 0;
  // Bundle savings preview ("frequently bought together"); server re-resolves.
  const bundleAmount = computeBundleDiscounts(
    items,
    commerce?.bundles,
  ).total_amount_iqd;
  // The shop's offer the cart meets ("10% off from 50,000"), its own row.
  // No governorate here, so an offer for some governorates shows at checkout.
  // Stacked as the checkout stacks them: offer, coupon, bundle.
  const [offerAmount, couponApplied, bundleApplied] = stackDiscounts(subtotal, [
    offerDiscount(ctx.tenant, items, null).amount,
    couponAmount,
    bundleAmount,
  ]).applied;
  const discountAmount = couponApplied + bundleApplied;
  const total = subtotal - offerAmount - discountAmount + (delivery.known ? delivery.fee_iqd : 0);
  /** The default style's chrome: Arabic in every locale but English. */
  const chrome: LocaleCode = t ? "ar" : "en";

  // Nothing in the cart: the empty state above already says it and leads to
  // the products. A bill of zeros and a dead button under it only confuse.
  if (cartLoaded && empty) return null;

  async function applyPromo(): Promise<void> {
    const typed = promoCode.trim();
    if (!typed) {
      setCoupon(null);
      if (keyOn) await removeStoreCode();
      setPromoStatus("idle");
      return;
    }
    // The store's codes are not in the page: ask the server about this one.
    const answer = await applyStoreCode(tenantId, typed);
    if (answer.kind === "key") {
      setCoupon(null);
      setPromoStatus("applied");
      return;
    }
    if (answer.kind === "coupon" && computeDiscount(subtotal, typed, [answer.discount])) {
      // One code at a time: the coupon replaces the shopper's other code.
      if (keyOn) await removeStoreCode();
      setCoupon(answer.discount);
      setPromoStatus("applied");
    } else {
      setCoupon(null);
      setPromoStatus("invalid");
    }
  }

  const phone =
    (ctx.tenant as { contact_phone?: string | null } | undefined)
      ?.contact_phone ?? null;
  const waHref = empty
    ? null
    : whatsappCartLink(
        phone,
        {
          items: items.map((i) => ({
            name: i.name,
            variant: i.variant_name,
            quantity: i.quantity,
          })),
          // Marked «بدون التوصيل» while the governorates' fees differ, as
          // the total row is.
          total: { amount: formatPrice(total, locale), withDelivery: delivery.known },
        },
        locale,
      );

  if (props.style === "soft") {
    const note = [
      delivery.known ? null : cs("deliveryVaries", locale),
      eta
        ? cs("deliveryWithin", locale, {
            hours:
              eta.min === eta.max
                ? formatHours(eta.min, locale)
                : `${formatHours(eta.min, locale)} – ${formatHours(eta.max, locale)}`,
          })
        : null,
    ]
      .filter(Boolean)
      .join(" · ");
    return (
      <SoftCartSummary
        locale={locale}
        heading={heading}
        checkoutLabel={checkoutLabel}
        checkoutHref={empty ? null : `${base}/checkout`}
        subtotal={subtotal}
        delivery={delivery}
        deliveryNote={note}
        offerAmount={offerAmount}
        discountAmount={discountAmount}
        discountCode={discount?.code ?? null}
        total={total}
        waHref={waHref}
        dressed={props.look_id !== undefined}
        waiting={!cartLoaded}
        promo={
          props.show_promo_input
            ? {
                value: promoCode,
                status: promoStatus,
                onChange: (v) => {
                  setPromoCode(v);
                  setPromoStatus("idle");
                },
                onApply: () => void applyPromo(),
              }
            : null
        }
      />
    );
  }

  return (
    <section className="px-4 py-bk-section-dense">
      <div
        className="p-bk-lg sm:p-bk-xl"
        style={{
          backgroundColor: RAISED_CARD_BG,
          color: "var(--bk-ink, #1a1a1a)",
          border: INK_BORDER,
          borderRadius: "var(--bk-radius-card, 1rem)",
          boxShadow: "var(--bk-shadow-card, 4px 4px 0px 0px #1a1a1a)",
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
        <dl className="space-y-bk-xs font-body text-sm tabular-nums">
          <div className={line}>
            <dt className="text-bk-ink-soft">
              {t ? "المجموع الفرعي" : "Subtotal"}
            </dt>
            <dd className="font-display font-black text-bk-ink">
              <bdi>{formatPrice(subtotal, locale)}</bdi>
            </dd>
          </div>
          <div className={line}>
            <dt className="text-bk-ink-soft">{t ? "التوصيل" : "Delivery"}</dt>
            <dd className="font-display font-black text-bk-ink">
              {!delivery.known ? (
                <bdi>{deliveryRangeText(delivery.range, chrome)}</bdi>
              ) : delivery.fee_iqd === 0 ? (
                <span
                  className="inline-flex items-center gap-1 px-2.5 py-0.5 text-xs bk-caps"
                  style={{
                    backgroundColor:
                      "color-mix(in srgb, var(--bk-success, #7cf0bd) 18%, transparent)",
                    color: "var(--bk-ink, #1a1a1a)",
                    border: INK_BORDER,
                    borderRadius: "var(--bk-radius-pill, 9999px)",
                  }}
                >
                  {t ? "مجاني" : "Free"}
                </span>
              ) : (
                <bdi>{formatPrice(delivery.fee_iqd, locale)}</bdi>
              )}
            </dd>
          </div>
          {(!delivery.known || eta) && (
            <div className={cn("-mt-1 text-xs text-bk-ink-soft", readingTextClass(locale))} data-delivery-note>
              {[
                delivery.known ? null : cs("deliveryVaries", chrome),
                eta
                  ? (t ? "التوصيل خلال " : "Delivery in ") +
                    (eta.min === eta.max
                      ? formatHours(eta.min, locale)
                      : `${formatHours(eta.min, locale)} – ${formatHours(eta.max, locale)}`)
                  : null,
              ]
                .filter(Boolean)
                .join(" · ")}
            </div>
          )}
          {offerAmount > 0 && (
            <div className={line} data-offer-discount>
              <dt className="text-bk-ink-soft">{t ? "خصم العرض" : "Offer"}</dt>
              <dd className="font-display font-black text-bk-success">
                <bdi>−{formatPrice(offerAmount, locale)}</bdi>
              </dd>
            </div>
          )}
          {discountAmount > 0 && (
            <div className={line}>
              <dt className="text-bk-ink-soft">
                {t ? "الخصم" : "Discount"}
                {discount ? ` (${discount.code})` : ""}
              </dt>
              <dd className="font-display font-black text-bk-success">
                <bdi>−{formatPrice(discountAmount, locale)}</bdi>
              </dd>
            </div>
          )}
          <div
            className={cn(line, "pt-bk-xs")}
            style={{ borderTop: DASHED_DIVIDER }}
          >
            <dt className="font-display font-black bk-caps text-bk-ink">
              {t ? "المجموع" : "Total"}
              {!delivery.known && (
                <span className="ms-1 font-body text-xs font-normal normal-case text-bk-ink-soft">
                  {cs("totalBeforeDelivery", chrome)}
                </span>
              )}
            </dt>
            <dd className="font-display font-black text-xl text-bk-primary-text">
              <bdi>{formatPrice(total, locale)}</bdi>
            </dd>
          </div>
        </dl>
        {props.show_promo_input && (
          <div className="mt-bk-md space-y-bk-xs">
            <label
              htmlFor="cart-promo-input"
              className={cn(
                "block font-label font-bold text-xs bk-caps tracking-[0.2em] text-bk-ink-soft",
                readingTextClass(locale),
              )}
            >
              {t ? "كود الخصم" : "Promo code"}
            </label>
            <div className={cn("flex gap-bk-xs", readingRowClass(locale))}>
              <input
                id="cart-promo-input"
                type="text"
                autoComplete="off"
                value={promoCode}
                onChange={(e) => {
                  setPromoCode(e.target.value);
                  setPromoStatus("idle");
                }}
                aria-invalid={promoStatus === "invalid" || undefined}
                aria-describedby={
                  promoStatus === "idle" ? undefined : "cart-promo-status"
                }
                className="flex-1 min-w-0 px-3 py-2 font-body text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-bk-focus"
                style={{
                  backgroundColor: "var(--bk-surface, #ffffff)",
                  border: FIELD_BORDER,
                  borderRadius: "var(--bk-radius-input, 0.75rem)",
                  color: "var(--bk-ink, #1a1a1a)",
                }}
                placeholder={t ? "اكتب الكود" : "Enter code"}
              />
              <ChunkyButton
                type="button"
                bg="butter"
                size="sm"
                onClick={() => void applyPromo()}
              >
                {t ? "تطبيق" : "Apply"}
              </ChunkyButton>
            </div>
            {promoStatus === "invalid" && (
              <p
                id="cart-promo-status"
                role="alert"
                className="font-label font-bold text-xs text-bk-danger"
              >
                {t ? "الكود مو صحيح" : "Code not valid"}
              </p>
            )}
            {promoStatus === "applied" && (
              <p
                id="cart-promo-status"
                className="font-label font-bold text-xs text-bk-ink"
              >
                {t ? "انطبق الكود" : "Code applied"}
              </p>
            )}
          </div>
        )}
        <div className="mt-bk-lg">
          {/* A link must never wrap a button (invalid HTML, double tab stop):
              the CTA is an anchor when it can go somewhere and a disabled
              button when the cart is empty. */}
          {empty ? (
            <ChunkyButton type="button" bg="pink" size="lg" fullWidth disabled>
              {checkoutLabel}
            </ChunkyButton>
          ) : (
            <ChunkyLink
              href={`${base}/checkout`}
              bg="pink"
              size="lg"
              fullWidth
              data-i18n-field="checkout_label_i18n"
            >
              {checkoutLabel}
            </ChunkyLink>
          )}
          <p className="mt-bk-xs text-center font-body text-xs text-bk-ink-soft">
            {t
              ? "تدفع نقداً للمندوب، وما تدفع شي قبلها."
              : "You pay the courier in cash, nothing upfront."}
          </p>
        </div>

        {/* "OR" → Order on WhatsApp (only when the tenant phone is plausible). */}
        {waHref && (
          <>
            <div className="my-bk-sm flex items-center gap-bk-sm">
              <span
                aria-hidden="true"
                className="flex-1"
                style={{
                  height: "var(--bk-border-thickness, 3px)",
                  backgroundColor: "var(--bk-divider, rgb(26 26 26 / 0.15))",
                }}
              />
              <span className="font-display font-black text-sm bk-caps text-bk-ink-soft">
                {t ? "أو" : "Or"}
              </span>
              <span
                aria-hidden="true"
                className="flex-1"
                style={{
                  height: "var(--bk-border-thickness, 3px)",
                  backgroundColor: "var(--bk-divider, rgb(26 26 26 / 0.15))",
                }}
              />
            </div>
            <WhatsAppButton href={waHref} tone="solid" size="lg" fullWidth>
              {t ? "اطلب عبر واتساب" : "Order on WhatsApp"}
            </WhatsAppButton>
          </>
        )}
      </div>
    </section>
  );
}

/** style "soft" (slice 1h): the express receipt and its order button. */
function SoftCartSummary({
  locale,
  heading,
  checkoutLabel,
  checkoutHref,
  subtotal,
  delivery,
  deliveryNote,
  offerAmount,
  discountAmount,
  discountCode,
  total,
  waHref,
  dressed,
  waiting,
  promo,
}: {
  locale: LocaleCode;
  heading: string;
  checkoutLabel: string;
  /** Null while the cart is empty: the action is a disabled button. */
  checkoutHref: string | null;
  subtotal: number;
  delivery: DeliveryQuote;
  deliveryNote: string;
  /** The shop's offer the cart met, shown on its own row. */
  offerAmount: number;
  discountAmount: number;
  discountCode: string | null;
  total: number;
  waHref: string | null;
  /** A look lays the panel out (looks/order-pages): its order button carries
   *  the total, so the one bar in reach says what is paid. */
  dressed: boolean;
  /** The saved cart is not read yet: a look keeps the zeros out of sight. */
  waiting: boolean;
  promo: {
    value: string;
    status: "idle" | "applied" | "invalid";
    onChange: (value: string) => void;
    onApply: () => void;
  } | null;
}) {
  const rtl = readsRtl(locale);
  const totalNote = delivery.known ? undefined : cs("totalBeforeDelivery", locale);
  const inButton = dressed ? (
    <>
      <PriceParts amount={total} locale={locale} />
      {totalNote ? <small> {totalNote}</small> : null}
    </>
  ) : undefined;
  return (
    <section
      className="px-4 py-bk-section-dense"
      data-cart-style="soft"
      {...(dressed && dressAs("sum", locale, waiting))}
    >
      <ChapterHeading locale={locale} title={heading} titleField="heading_i18n" />
      <div className={cn(SOFT_RECEIPT, "divide-y divide-dashed divide-bk-divider px-4")} data-receipt-soft="">
        <div>
          <ReceiptRow rtl={rtl} label={cs("subtotal", locale)} value={<bdi>{formatPrice(subtotal, locale)}</bdi>} />
          <ReceiptRow
            rtl={rtl}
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
          {deliveryNote && (
            <p
              className={cn("-mt-1 pb-2 font-bk-body text-xs text-bk-ink-soft", rtl ? "text-right" : "text-left")}
              data-delivery-note
            >
              {deliveryNote}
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
              label={cs("discount", locale)}
              note={discountCode ?? undefined}
              value={<bdi>−{formatPrice(discountAmount, locale)}</bdi>}
            />
          )}
        </div>
        <ReceiptRow
          rtl={rtl}
          strong
          label={cs("total", locale)}
          note={totalNote}
          value={<bdi>{formatPrice(total, locale)}</bdi>}
        />
      </div>
      {promo && (
        <div className="mt-bk-sm space-y-1">
          <label htmlFor="cart-promo-input" className="block font-bk-body text-[13px] font-bold text-bk-ink-soft">
            {cs("promoLabel", locale)}
          </label>
          <div className={cn("flex gap-2", rtl && "flex-row-reverse")}>
            <input
              id="cart-promo-input"
              type="text"
              autoComplete="off"
              value={promo.value}
              onChange={(e) => promo.onChange(e.target.value)}
              aria-invalid={promo.status === "invalid" || undefined}
              aria-describedby={promo.status === "idle" ? undefined : "cart-promo-status"}
              className={cn(SOFT_FIELD, "min-w-0 flex-1")}
              placeholder={cs("promoPlaceholder", locale)}
            />
            <button
              type="button"
              onClick={promo.onApply}
              className="min-h-[52px] shrink-0 rounded-bk-input border-bk border-bk-divider bg-bk-surface px-4 font-bk-body text-sm font-bold text-bk-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-bk-focus"
            >
              {cs("promoApply", locale)}
            </button>
          </div>
          {promo.status === "invalid" && (
            <p id="cart-promo-status" role="alert" className="font-bk-body text-xs font-bold text-bk-danger">
              {cs("promoInvalid", locale)}
            </p>
          )}
          {promo.status === "applied" && (
            <p id="cart-promo-status" role="status" className="font-bk-body text-xs font-bold text-bk-ink">
              {cs("promoApplied", locale)}
            </p>
          )}
        </div>
      )}
      <div className="mt-bk-md space-y-bk-xs">
        {checkoutHref ? (
          <a href={checkoutHref} className={SOFT_PRIMARY}>
            <SoftPrimaryBody label={checkoutLabel} labelField="checkout_label_i18n" sub={inButton} rtl={rtl} />
          </a>
        ) : (
          <button type="button" disabled className={SOFT_PRIMARY}>
            <SoftPrimaryBody label={checkoutLabel} sub={inButton} rtl={rtl} />
          </button>
        )}
        {waHref && <SoftWhatsappLink href={waHref} label={cs("orderOnWhatsapp", locale)} rtl={rtl} />}
      </div>
    </section>
  );
}
