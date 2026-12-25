// Express checkout: a quiet receipt (item, delivery, total) and the CTA
// row — a soft WhatsApp tile on the left of the big submit. The receipt
// above carries the money; the submit carries only the action (bold label,
// an arrow that nudges and a light sweep every few seconds, and the order's
// answer once it is tapped), so the one price on the button can never disagree with the
// receipt or leave delivery out.
// With `cta_layout: "dock"` (slice 1i) the same buttons sit in one espresso
// capsule instead (dock.tsx), in the row's place.

import { useState } from "react";
import {
  cn,
  IRAQ_GOVERNORATES,
  computeDeliveryFee,
  resolveI18n,
} from "@scheniders/shared";
import type { GovernorateShippingConfig, LocaleCode } from "@scheniders/shared";
import { ContactLine } from "../helpers/contact-line";
import { EXPRESS_SUBMIT_ID, useFormWatched } from "../helpers/express-order-store";
import { formatPrice } from "../helpers/format";
import { OrderPressBody } from "../helpers/order-press";
import { MaterialIcon, WhatsAppIcon } from "../helpers/primitives";
import { SOFT_PRESS } from "../helpers/soft-commerce";
import { SorryCreditLine } from "../helpers/sorry-credit-line";
import { TotalStatus } from "../helpers/total-status";
import { useArrivalDay } from "./arrival-day";
import { CartAddedStatus, CartTile, type CartAddOutcome, type CartNote } from "./cart-action";
import { ExpressDock } from "./dock";
import { displayNameOf } from "./identity-label";
import type { ExpressModel } from "./model";
import { PointsEarn } from "./points-earn";
import { PromiseBand } from "./promise-band";
import { readsRtl, xs } from "./text";
import { ExpressTrustStrip } from "./trust-strip";

/** «الوصول المتوقع»: drawn only once the client knows today's date. */
function ArrivalRow({ m, locale, rtl }: { m: ExpressModel; locale: LocaleCode; rtl: boolean }) {
  const line = useArrivalDay(m.arrivalHours, locale);
  if (!line) return null;
  return (
    <Row
      rtl={rtl}
      label={xs("arrivalRow", locale)}
      value={
        <span data-arrival-day="" className="font-bold text-bk-ink">
          {line}
        </span>
      }
    />
  );
}

/** True when every governorate's computed fee is 0 for this basket. */
export function isDeliveryFreeEverywhere(
  subtotal: number,
  qty: number,
  shipping: GovernorateShippingConfig | null | undefined,
): boolean {
  return IRAQ_GOVERNORATES.every(
    (g) => computeDeliveryFee(subtotal, qty, { shipping, governorate: g.code }) === 0,
  );
}

function Row({
  rtl,
  label,
  note,
  value,
  strong,
}: {
  rtl: boolean;
  label: React.ReactNode;
  note?: string;
  value: React.ReactNode;
  strong?: boolean;
}) {
  return (
    <div
      className={cn(
        "flex items-center justify-between gap-3",
        strong ? "py-3" : "py-2",
        rtl && "flex-row-reverse",
      )}
    >
      <span
        className={cn(
          "flex min-w-0 items-baseline gap-1.5 font-bk-body",
          rtl && "flex-row-reverse",
          strong ? "text-[15px] font-black text-bk-ink" : "text-[13px] text-bk-ink-soft",
        )}
      >
        <span className="truncate">{label}</span>
        {note && <bdi className="shrink-0 text-xs text-bk-ink-faint tabular-nums">{note}</bdi>}
      </span>
      <span
        className={cn(
          "shrink-0 whitespace-nowrap tabular-nums",
          strong
            ? "font-bk-display text-[22px] font-black leading-none text-bk-ink"
            : "font-bk-body text-[13px] font-bold text-bk-ink",
        )}
      >
        {value}
      </span>
    </div>
  );
}

/** cta_proof: a customer's own words and where they said them, quoted
 *  between the receipt and the buttons. */
function CtaProof({ quote, source, rtl }: { quote: string; source: string; rtl: boolean }) {
  return (
    <figure
      data-cta-proof=""
      className={cn(
        "rounded-bk-card bg-bk-surface-alt px-4 py-3",
        rtl ? "text-right" : "text-left",
      )}
    >
      <blockquote className="font-bk-body text-[15px] font-bold leading-relaxed text-bk-ink">
        «{quote}»
      </blockquote>
      {source && (
        <figcaption className="mt-1 font-bk-body text-xs text-bk-ink-soft">{source}</figcaption>
      )}
    </figure>
  );
}

export function CheckoutRow({
  m,
  locale,
  waHref,
  waFallbackHref,
}: {
  m: ExpressModel;
  locale: LocaleCode;
  /** The WhatsApp order link — built by the express view, which owns the
   *  landmark the message must carry. Null = no WhatsApp tile. */
  waHref: string | null;
  /** The same order on WhatsApp, offered when a submit ends `unconfirmed`
   *  (landmark included). Null = the store has no WhatsApp number. */
  waFallbackHref: string | null;
}) {
  const rtl = readsRtl(locale);
  // While a form-aware sticky bar watches this product, the receipt and the
  // submit carry the marks it scrolls to and focuses (spec §1.8). Never in
  // server markup: only the bar's mount effect sets the watch.
  const watched = useFormWatched(m.product.id);
  const freeEverywhere = isDeliveryFreeEverywhere(m.subtotal, m.qty, m.shipping);
  // color_lock (D4): green is for WhatsApp and success states only.
  const freeInk = m.props.color_lock === true ? "text-bk-ink" : "text-bk-success";
  const gift = resolveI18n(m.props.receipt_gift_i18n, locale).trim();
  // promise_layout "band": the band replaces the reassurance line, the
  // contact line and the under-CTA chips, and renders after the status
  // messages so they stay directly under the submit.
  const band = m.props.promise_layout === "band";
  const idle = !m.oos && !m.press;
  // add_to_cart (slice 1g): the «أضف للسلة» tile between the WhatsApp tile
  // and the submit, and its confirmation wrapped onto a line of its own
  // under them. Both live inside this row, so the receipt above and every
  // block below keep their place (and React's useId paths).
  const cart = m.props.add_to_cart === true && !m.oos;
  const [cartNote, setCartNote] = useState<CartNote | null>(null);
  const onCartAdded = (outcome: CartAddOutcome) =>
    setCartNote((prev) => ({ ...outcome, seq: (prev?.seq ?? 0) + 1 }));
  // cta_layout "dock" (slice 1i): the same buttons in one espresso capsule,
  // in this row's place, so nothing above or below it moves.
  const dock = m.props.cta_layout === "dock";
  const saving =
    m.props.show_savings && m.compareAt !== null && m.compareAt > m.price
      ? (m.compareAt - m.price) * m.qty
      : 0;
  // cta_proof: one real customer quote right above the order buttons.
  const proofQuote = resolveI18n(m.props.cta_proof?.quote_i18n, locale);
  const proof = proofQuote
    ? { quote: proofQuote, source: resolveI18n(m.props.cta_proof?.source_i18n, locale) }
    : null;
  const submitLabel = m.oos ? m.s("outOfStock") : resolveI18n(m.props.submit_label_i18n, locale);

  return (
    <div className="space-y-bk-sm">
      <SorryCreditLine credit={m.sorryCredit} used={m.creditAmount} locale={locale} />
      <div
        className="divide-y divide-dashed divide-bk-divider rounded-bk-card border-bk border-bk-divider px-4"
        data-receipt={watched ? "" : undefined}
      >
        <div>
          <Row
            rtl={rtl}
            label={displayNameOf(m.product)}
            note={`× ${m.qty}`}
            value={
              saving > 0 ? (
                // show_savings: the item at its regular price in red, the
                // saving under it in green, so the rows add up to the total.
                <bdi className="text-bk-danger line-through decoration-1" data-receipt-regular="">
                  {formatPrice(m.subtotal + saving, locale)}
                </bdi>
              ) : (
                <bdi>{formatPrice(m.subtotal, locale)}</bdi>
              )
            }
          />
          {saving > 0 && (
            <Row
              rtl={rtl}
              label={xs("savingsRow", locale)}
              value={
                <bdi className="text-bk-success" data-receipt-saving="">
                  −{formatPrice(saving, locale)}
                </bdi>
              }
            />
          )}
          {gift && (
            <Row
              rtl={rtl}
              label={
                <span className={cn("inline-flex items-center gap-1.5", rtl && "flex-row-reverse")}>
                  <MaterialIcon name="redeem" className="text-base" />
                  {gift}
                </span>
              }
              value={
                <span data-receipt-gift="" className={freeInk}>
                  {xs("deliveryFree", locale)}
                </span>
              }
            />
          )}
          {m.offerAmount > 0 && (
            <Row
              rtl={rtl}
              label={xs("offerRow", locale)}
              value={<bdi>−{formatPrice(m.offerAmount, locale)}</bdi>}
            />
          )}
          {m.referralAmount > 0 && (
            <Row
              rtl={rtl}
              label={xs("referralRow", locale)}
              value={<bdi>−{formatPrice(m.referralAmount, locale)}</bdi>}
            />
          )}
          {m.pointsDiscount > 0 && (
            <Row
              rtl={rtl}
              label={xs("pointsRow", locale)}
              value={<bdi>−{formatPrice(m.pointsDiscount, locale)}</bdi>}
            />
          )}
          {m.creditAmount > 0 && (
            <Row
              rtl={rtl}
              label={xs("creditRow", locale)}
              value={<bdi>−{formatPrice(m.creditAmount, locale)}</bdi>}
            />
          )}
          <Row
            rtl={rtl}
            label={xs("delivery", locale)}
            value={
              <span data-delivery-fee>
                {freeEverywhere ? (
                  <span className={freeInk}>{xs("deliveryFreeEverywhere", locale)}</span>
                ) : m.delivery === null ? (
                  <span className="font-normal text-bk-ink-faint">{xs("deliveryPending", locale)}</span>
                ) : m.delivery === 0 ? (
                  <span className={freeInk}>{xs("deliveryFree", locale)}</span>
                ) : (
                  <bdi>{formatPrice(m.delivery, locale)}</bdi>
                )}
              </span>
            }
          />
          {m.props.show_arrival_day === true && <ArrivalRow m={m} locale={locale} rtl={rtl} />}
        </div>
        <Row
          rtl={rtl}
          strong
          label={xs("totalPlain", locale)}
          value={
            <>
              <bdi>{formatPrice(m.total, locale)}</bdi>
              <TotalStatus label={xs("totalPlain", locale)} total={formatPrice(m.total, locale)} />
            </>
          }
        />
        {(m.pointsEarn || m.pointsRedeem) && (
          <PointsEarn earn={m.pointsEarn} redeem={m.pointsRedeem} locale={locale} rtl={rtl} />
        )}
      </div>

      {proof && <CtaProof quote={proof.quote} source={proof.source} rtl={rtl} />}
      {dock ? (
        <ExpressDock
          m={m}
          locale={locale}
          waHref={waHref}
          submitId={watched ? EXPRESS_SUBMIT_ID : undefined}
          submitLabel={submitLabel}
          cart={cart}
          note={cartNote}
          onAdded={onCartAdded}
        />
      ) : (
        <div
          className={cn("flex items-stretch gap-2", cart && "flex-wrap")}
          data-layer="submit"
          data-layer-label="Order buttons"
        >
          {waHref && (
            <a
              href={waHref}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={xs("whatsapp", locale)}
              className="flex w-16 shrink-0 flex-col items-center justify-center gap-1 rounded-bk-input border-bk border-bk-success/25 bg-bk-success/10 text-bk-success transition-[transform,background-color] duration-bk-fast hover:bg-bk-success/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-bk-focus active:scale-95 active:bg-bk-success/25 motion-reduce:transition-none"
            >
              <WhatsAppIcon shadow={false} className="h-7 w-7" />
              <span className="font-bk-body text-[11px] font-bold leading-none text-bk-ink-soft">
                {xs("whatsappShort", locale)}
              </span>
            </a>
          )}
          {cart && <CartTile m={m} locale={locale} onAdded={onCartAdded} />}
          <button
            type="submit"
            id={watched ? EXPRESS_SUBMIT_ID : undefined}
            disabled={m.oos || m.press !== null}
            aria-busy={m.submitting || undefined}
            aria-describedby={
              m.status === "error" || m.status === "unconfirmed" ? m.submitErrorId : undefined
            }
            className={cn(
              "relative isolate flex min-h-[60px] flex-1 items-center justify-center gap-3 overflow-hidden rounded-bk-input bg-bk-primary px-5 text-bk-on-primary shadow-bk-button",
              "transition-[transform,background-color,box-shadow] duration-bk-fast motion-reduce:transition-none",
              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-bk-focus focus-visible:ring-offset-2 focus-visible:ring-offset-bk-surface",
              // On its way the order keeps the button's full colour: it answers, it is not off.
              m.press ? "cursor-progress" : "disabled:cursor-not-allowed disabled:bg-bk-primary-disabled disabled:shadow-none",
              idle && "hover:bg-bk-primary-hover active:scale-[0.97] active:bg-bk-primary-active active:shadow-none",
              rtl && "flex-row-reverse",
              // Three targets in one row: the submit gives up side padding,
              // never its label, down to 360px.
              cart && "min-w-0 gap-2 px-3",
            )}
          >
            {idle && (
              <span
                aria-hidden="true"
                className={cn(
                  "bk-xp-sheen pointer-events-none absolute inset-y-0 left-0 -z-10 w-2/5",
                  rtl && "bk-xp-sheen-rtl",
                )}
              />
            )}
            {m.press ? (
              <OrderPressBody press={m.press} from={submitLabel} rtl={rtl} {...SOFT_PRESS} />
            ) : (
              <>
                <span className="font-bk-display text-[19px] font-black leading-tight">{submitLabel}</span>
                {!m.oos && (
                  <span
                    aria-hidden="true"
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-bk-pill bg-bk-on-primary/15"
                  >
                    <MaterialIcon
                      name={rtl ? "arrow_back" : "arrow_forward"}
                      className={cn("text-xl", rtl ? "bk-xp-nudge-rtl" : "bk-xp-nudge")}
                    />
                  </span>
                )}
              </>
            )}
          </button>
          {cart && <CartAddedStatus note={cartNote} locale={locale} />}
        </div>
      )}

      {!band && m.reassurance && (
        <p
          className={cn(
            "flex items-center justify-center gap-1.5 text-center font-bk-body text-[13px] text-bk-ink-soft",
            rtl && "flex-row-reverse",
          )}
          data-i18n-field={m.reassuranceOwn ? "reassurance_i18n" : undefined}
        >
          <MaterialIcon
            name="verified_user"
            className={m.props.color_lock === true ? "text-base text-bk-ink" : "text-base text-bk-success"}
          />
          {m.reassurance}
        </p>
      )}

      {!band && m.contactConfig && (
        <ContactLine
          contact={m.contactConfig}
          locale={locale}
          initialNow={m.ctx.runtime.now}
          className={cn(
            "flex items-center justify-center gap-1.5 text-center font-bk-body text-[13px] text-bk-ink-soft",
            rtl && "flex-row-reverse",
          )}
          iconClassName="text-base text-bk-primary"
        />
      )}

      {m.status === "error" && (
        <p
          id={m.submitErrorId}
          role="alert"
          className="text-center font-bk-body text-sm font-bold text-bk-danger"
        >
          {m.errorMsg ?? m.s("errGeneric")}
        </p>
      )}
      {m.status === "ok" && (
        <p role="status" className="sr-only">
          {m.s("orderReceived")}
        </p>
      )}
      {m.status === "unconfirmed" && (
        <div id={m.submitErrorId} role="alert" className="space-y-bk-xs">
          <p className="text-center font-bk-body text-sm font-bold text-bk-danger">
            {m.errorMsg ?? m.s("orderUnconfirmed")}
          </p>
          {waFallbackHref && (
            <a
              href={waFallbackHref}
              target="_blank"
              rel="noopener noreferrer"
              data-wa-fallback="true"
              className={cn(
                "flex min-h-[52px] items-center justify-center gap-2 rounded-bk-input border-bk border-bk-success/25 bg-bk-success/10 px-4 font-bk-body text-[15px] font-bold text-bk-success transition-colors duration-bk-fast hover:bg-bk-success/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-bk-focus motion-reduce:transition-none",
                rtl && "flex-row-reverse",
              )}
            >
              <WhatsAppIcon shadow={false} className="h-6 w-6" />
              {m.s("sendOnWhatsapp")}
            </a>
          )}
        </div>
      )}
      {m.status === "duplicate" && (
        <p role="status" className="text-center font-bk-body text-sm font-bold text-bk-success">
          {m.s("alreadyOrdered")}
        </p>
      )}

      {!band && m.props.trust_chips_placement === "under_cta" && m.trustChips.length > 0 && (
        <ExpressTrustStrip chips={m.trustChips} locale={locale} />
      )}

      {band && <PromiseBand m={m} locale={locale} freeEverywhere={freeEverywhere} />}
    </div>
  );
}
