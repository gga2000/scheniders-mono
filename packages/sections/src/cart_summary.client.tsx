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

import type { ReactNode, RefObject } from "react";
import { formatHours, resolveI18n, summarizeDelivery } from "@scheniders/shared";
import type { DeliveryQuote, LocaleCode, StoreConfigV2 } from "@scheniders/shared";
import { GroupPart, StartTogether } from "./group-basket/cart-cards";
import { useGroup } from "./group-basket/store";
import { CenteredSectionHeader, ChunkyButton, ChunkyLink, WhatsAppButton } from "./helpers/primitives";
import { ChapterHeading } from "./helpers/chapter-heading";
import { useStoreBase } from "./helpers/store-context";
import { formatPrice } from "./helpers/format";
import { cartBill, type CartBill, type CodeRow } from "./helpers/cart-bill";
import { useCart, useCartHydrated } from "./helpers/cart-store";
import { readingRowClass, readingTextClass, readsRtl } from "./helpers/reading";
import { RollingPrice } from "./helpers/rolling-price";
import {
  PriceParts,
  ReceiptRow,
  SOFT_PRIMARY,
  SOFT_RECEIPT,
  SoftPrimaryBody,
  SoftWhatsappLink,
  dressAs,
} from "./helpers/soft-commerce";
import { FIELD_BORDER, cn } from "./helpers/utils";
import { whatsappCartLink } from "./helpers/whatsapp";
import { cs, deliveryRangeText } from "./cart_checkout.strings";
import { CodeBox } from "./code-ticket/code-box";
import { CodeTicket } from "./code-ticket/code-ticket";
import { CountedFigure } from "./code-ticket/counted-figure";
import { RemoveCode } from "./code-ticket/remove-code";
import { TicketSpot } from "./code-ticket/ticket-spot";
import { useStoreCode } from "./code-ticket/use-store-code";
import { useTicket } from "./code-ticket/use-ticket";
import { whatItGives, worksFrom } from "./code-ticket/what-it-gives";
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
  groupBasket,
}: {
  props: Props;
  ctx: ClientSectionContext;
  /** Whether the shop lets several people fill one basket. */
  groupBasket: boolean;
}) {
  const locale = ctx.runtime.locale;
  const t = locale !== "en";
  const base = useStoreBase();
  const items = useCart((s) => s.items);
  const cartLoaded = useCartHydrated();
  const tenantId = ctx.tenant.id;
  const heading = resolveI18n(props.heading_i18n, locale);
  const checkoutLabel = resolveI18n(props.checkout_label_i18n, locale);

  const empty = items.length === 0;
  const rtl = readsRtl(locale);
  const line = cn("flex justify-between", readingRowClass(locale));
  const commerce = (
    ctx.tenant as { store_config_v2?: StoreConfigV2 | null } | undefined
  )?.store_config_v2?.commerce;
  const code = useStoreCode(ctx.tenant, useCart((s) => s.getTotal()));
  const now = cartBill({ tenant: ctx.tenant, commerce, items, coupon: code.coupon, key: code.key });
  // Without its box on the page a code is only a row of the bill.
  const ticketOf = props.show_promo_input ? code.on : null;
  const ticket = useTicket<CartBill>({ code: ticketOf, saves: now.codeRow !== null, bill: now }, rtl);
  /** What the bill shows: until the code's saving has landed in it, the figures from before. */
  const bill = ticket.bill;
  // A delivery time only when the merchant set one for every governorate.
  const eta = summarizeDelivery(commerce, now.basket).eta_hours;
  const gives = whatItGives(code, locale);
  const needs = worksFrom(code);
  /** The default style's chrome: Arabic in every locale but English. */
  const chrome: LocaleCode = t ? "ar" : "en";
  const framed = props.style !== "soft";

  const group = useGroup();
  // In a shared basket this cart is one part of an order: the basket's own page has the bill.
  if (group) {
    return (
      <section className="px-4 py-bk-section-dense" {...(props.look_id !== undefined && dressAs("group", locale))}>
        <GroupPart group={group} tenantId={tenantId} locale={locale} framed={framed} />
      </section>
    );
  }
  // Nothing in the cart: the empty state above already says it and leads to
  // the products. A bill of zeros and a dead button under it only confuse.
  if (cartLoaded && empty) return null;
  const together =
    cartLoaded && groupBasket ? (
      <div className="mt-bk-md" data-together="">
        <StartTogether tenantId={tenantId} locale={locale} framed={framed} />
      </div>
    ) : null;

  const applyCode = () => {
    ticket.asked();
    void code.apply();
  };

  /** A figure of the bill: on the ticket's torn end in the row the code lowers. */
  const figure = (row: CodeRow, amount: (of: CartBill) => ReactNode, wasThere: boolean): ReactNode =>
    ticketOf !== null && now.codeRow === row ? (
      <CountedFigure
        rtl={rtl}
        look={props.style === "soft" ? "soft" : "chunky"}
        falls={ticket.falls}
        landed={ticket.landed}
        before={wasThere ? amount(bill) : null}
      >
        {amount(now)}
      </CountedFigure>
    ) : (
      amount(bill)
    );
  /** The code brings this row, so the bill opens for it. */
  const opens = (row: CodeRow, wasThere: boolean) => (ticket.falls && now.codeRow === row && !wasThere ? "" : undefined);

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
          total: { amount: formatPrice(now.total, locale), withDelivery: now.delivery.known },
        },
        locale,
      );

  if (props.style === "soft") {
    const note = [
      bill.delivery.known ? null : cs("deliveryVaries", locale),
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
        receipt={ticket.root}
        bill={bill}
        codeRow={now.codeRow}
        figure={figure}
        opens={opens}
        deliveryNote={note}
        couponCode={ticketOf === null ? (code.coupon?.code ?? null) : null}
        // A cart that has just been read in is not a change of its total.
        rollsSince={cartLoaded ? "cart" : "page"}
        waHref={waHref}
        dressed={props.look_id !== undefined}
        waiting={!cartLoaded}
        together={together}
        codeBox={
          props.show_promo_input ? (
            <CodeBox
              locale={locale}
              store={code}
              gives={gives}
              counts={now.codeRow !== null && !ticket.falls}
              worksFrom={needs === null ? null : formatPrice(needs, locale)}
              forms={ticket.forms}
              onType={ticket.getReady}
              onApply={applyCode}
            />
          ) : null
        }
      />
    );
  }

  const off = (iqd: number) => <bdi>−{formatPrice(iqd, locale)}</bdi>;
  return (
    <section className="px-4 py-bk-section-dense">
      <div
        ref={ticket.root}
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
              <bdi>{formatPrice(bill.subtotal, locale)}</bdi>
            </dd>
          </div>
          <div className={line}>
            <dt className="text-bk-ink-soft">{t ? "التوصيل" : "Delivery"}</dt>
            <dd className="font-display font-black text-bk-ink">
              {figure("delivery", ({ delivery }) => <ChunkyDelivery delivery={delivery} locale={locale} />, true)}
            </dd>
          </div>
          {(!bill.delivery.known || eta) && (
            <div className={cn("-mt-1 text-xs text-bk-ink-soft", readingTextClass(locale))} data-delivery-note>
              {[
                bill.delivery.known ? null : cs("deliveryVaries", chrome),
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
          {(bill.offer > 0 || now.codeRow === "offer") && (
            <div className={line} data-offer-discount data-ticket-row={opens("offer", bill.offer > 0)}>
              <dt className="text-bk-ink-soft">{t ? "خصم العرض" : "Offer"}</dt>
              <dd className="font-display font-black text-bk-success">
                {figure("offer", (of) => off(of.offer), bill.offer > 0)}
              </dd>
            </div>
          )}
          {now.coupon > 0 && (
            <div className={line} data-ticket-row={opens("coupon", bill.coupon > 0)}>
              <dt className="text-bk-ink-soft">
                {ticketOf ? cs("codeDiscount", chrome) : `${t ? "الخصم" : "Discount"} (${code.on ?? ""})`}
              </dt>
              <dd className="font-display font-black text-bk-success">
                {figure("coupon", (of) => off(of.coupon), bill.coupon > 0)}
              </dd>
            </div>
          )}
          {bill.bundle > 0 && (
            <div className={line}>
              <dt className="text-bk-ink-soft">{t ? "الخصم" : "Discount"}</dt>
              <dd className="font-display font-black text-bk-success">{off(bill.bundle)}</dd>
            </div>
          )}
          <div
            className={cn(line, "pt-bk-xs")}
            style={{ borderTop: DASHED_DIVIDER }}
          >
            <dt className="font-display font-black bk-caps text-bk-ink">
              {t ? "المجموع" : "Total"}
              {!bill.delivery.known && (
                <span className="ms-1 font-body text-xs font-normal normal-case text-bk-ink-soft">
                  {cs("totalBeforeDelivery", chrome)}
                </span>
              )}
            </dt>
            <dd className="font-display font-black text-xl text-bk-primary-text">
              <bdi>{ticketOf ? <RollingPrice value={bill.total} locale={locale} /> : formatPrice(bill.total, locale)}</bdi>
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
            <TicketSpot
              forms={ticket.forms}
              field={
                <div className={cn("flex gap-bk-xs", readingRowClass(locale))}>
                  <input
                    id="cart-promo-input"
                    type="text"
                    autoComplete="off"
                    value={code.on ?? code.typed}
                    onFocus={ticket.getReady}
                    onChange={(e) => code.type(e.target.value)}
                    aria-invalid={code.answer === "no" || undefined}
                    aria-describedby={code.answer === "none" ? undefined : "cart-promo-status"}
                    className="flex-1 min-w-0 px-3 py-2 font-body text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-bk-focus"
                    style={{
                      backgroundColor: "var(--bk-surface, #ffffff)",
                      border: FIELD_BORDER,
                      borderRadius: "var(--bk-radius-input, 0.75rem)",
                      color: "var(--bk-ink, #1a1a1a)",
                    }}
                    placeholder={t ? "اكتب الكود" : "Enter code"}
                  />
                  <ChunkyButton type="button" bg="butter" size="sm" onClick={applyCode}>
                    {t ? "تطبيق" : "Apply"}
                  </ChunkyButton>
                </div>
              }
              ticket={
                ticketOf && (
                  <CodeTicket code={ticketOf} gives={gives} torn={now.codeRow !== null && !ticket.falls} rtl={rtl} look="chunky" />
                )
              }
            />
            {code.answer === "no" && (
              <p
                id="cart-promo-status"
                role="alert"
                className="font-label font-bold text-xs text-bk-danger"
              >
                {t ? "الكود مو صحيح" : "Code not valid"}
              </p>
            )}
            {code.answer === "yes" && (
              <p
                id="cart-promo-status"
                className="font-label font-bold text-xs text-bk-ink"
              >
                {t ? "انطبق الكود" : "Code applied"}
              </p>
            )}
            {ticketOf && (
              <div className={cn(line, "items-center font-label text-xs font-bold text-bk-ink")}>
                <p role="status">
                  {now.codeRow === null && needs !== null
                    ? cs("promoFrom", chrome, { amount: formatPrice(needs, locale) })
                    : cs("promoApplied", chrome)}
                </p>
                <RemoveCode code={ticketOf} locale={locale} busy={code.busy} onRemove={() => void code.remove()} />
              </div>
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
      {together}
    </section>
  );
}

/** The default style's delivery figure, «مجاني» on a small pill. */
function ChunkyDelivery({ delivery, locale }: { delivery: DeliveryQuote; locale: LocaleCode }) {
  const arabic = locale !== "en";
  if (!delivery.known) return <bdi>{deliveryRangeText(delivery.range, arabic ? "ar" : "en")}</bdi>;
  if (delivery.fee_iqd > 0) return <bdi>{formatPrice(delivery.fee_iqd, locale)}</bdi>;
  return (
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
      {arabic ? "مجاني" : "Free"}
    </span>
  );
}

/** style "soft" (slice 1h): the express receipt and its order button. */
function SoftCartSummary({
  locale,
  heading,
  checkoutLabel,
  checkoutHref,
  receipt,
  bill,
  codeRow,
  figure,
  opens,
  deliveryNote,
  couponCode,
  rollsSince,
  waHref,
  dressed,
  waiting,
  together,
  codeBox,
}: {
  locale: LocaleCode;
  heading: string;
  checkoutLabel: string;
  /** Null while the cart is empty: the action is a disabled button. */
  checkoutHref: string | null;
  receipt: RefObject<HTMLDivElement | null>;
  bill: CartBill;
  /** The row the shopper's code lowers, there before its saving has landed. */
  codeRow: CodeRow | null;
  figure: (row: CodeRow, amount: (of: CartBill) => ReactNode, wasThere: boolean) => ReactNode;
  opens: (row: CodeRow, wasThere: boolean) => "" | undefined;
  deliveryNote: string;
  /** Beside the coupon's row when no ticket on the page says it. */
  couponCode: string | null;
  /** The total rolls from one amount to the next for as long as this stays the same. */
  rollsSince: string;
  waHref: string | null;
  /** A look lays the panel out (looks/order-pages): its order button carries
   *  the total, so the one bar in reach says what is paid. */
  dressed: boolean;
  /** The saved cart is not read yet: a look keeps the zeros out of sight. */
  waiting: boolean;
  /** The card that makes this cart a shared basket. */
  together: ReactNode;
  codeBox: ReactNode;
}) {
  const rtl = readsRtl(locale);
  const off = (iqd: number) => <bdi>−{formatPrice(iqd, locale)}</bdi>;
  const deliveryFigure = ({ delivery }: CartBill) =>
    !delivery.known ? (
      <bdi>{deliveryRangeText(delivery.range, locale)}</bdi>
    ) : delivery.fee_iqd === 0 ? (
      cs("deliveryFree", locale)
    ) : (
      <bdi>{formatPrice(delivery.fee_iqd, locale)}</bdi>
    );
  const totalNote = bill.delivery.known ? undefined : cs("totalBeforeDelivery", locale);
  const inButton = dressed ? (
    <>
      <PriceParts amount={bill.total} locale={locale} />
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
      <div ref={receipt} className={cn(SOFT_RECEIPT, "divide-y divide-dashed divide-bk-divider px-4")} data-receipt-soft="">
        {codeBox}
        <div>
          <ReceiptRow rtl={rtl} label={cs("subtotal", locale)} value={<bdi>{formatPrice(bill.subtotal, locale)}</bdi>} />
          <ReceiptRow rtl={rtl} label={cs("delivery", locale)} value={figure("delivery", deliveryFigure, true)} />
          {deliveryNote && (
            <p
              className={cn("-mt-1 pb-2 font-bk-body text-xs text-bk-ink-soft", rtl ? "text-right" : "text-left")}
              data-delivery-note
            >
              {deliveryNote}
            </p>
          )}
          {(bill.offer > 0 || codeRow === "offer") && (
            <div data-ticket-row={opens("offer", bill.offer > 0)}>
              <ReceiptRow rtl={rtl} label={cs("offerDiscount", locale)} value={figure("offer", (of) => off(of.offer), bill.offer > 0)} />
            </div>
          )}
          {(bill.coupon > 0 || codeRow === "coupon") && (
            <div data-ticket-row={opens("coupon", bill.coupon > 0)}>
              <ReceiptRow
                rtl={rtl}
                label={cs("codeDiscount", locale)}
                note={couponCode ?? undefined}
                value={figure("coupon", (of) => off(of.coupon), bill.coupon > 0)}
              />
            </div>
          )}
          {bill.bundle > 0 && <ReceiptRow rtl={rtl} label={cs("discount", locale)} value={off(bill.bundle)} />}
        </div>
        <ReceiptRow
          rtl={rtl}
          strong
          label={cs("total", locale)}
          note={totalNote}
          value={
            <bdi>
              <RollingPrice key={rollsSince} value={bill.total} locale={locale} />
            </bdi>
          }
        />
      </div>
      {/* A look keeps the order button at the foot of the screen, so nothing comes after it. */}
      {dressed && together}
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
      {!dressed && together}
    </section>
  );
}
