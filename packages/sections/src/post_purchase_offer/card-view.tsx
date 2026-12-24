"use client";

// The after-order offer as a short card: a sheet that rises over the
// thank-you page with the product's photo, name, price, what the order
// total becomes and one button. It is the look every new offer starts with
// (the merchant can switch an offer to the long story page, deal-view).
// Built from the product alone: its photo, price, struck price and its
// own one line, in the store's colours. After one "no", a deal with a last
// chance shows that one here; after a yes, what was added and the new total.
//
// Portalled to <body> for the same reason as the story page (a fixed child
// of a contained or revealed section box stays hidden), and it carries the
// store's colours with it: they are set on the store's root, which the
// portal leaves, so they are read from the section and copied onto the sheet.

import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type RefObject } from "react";
import { createPortal } from "react-dom";
import Image from "next/image";
import type { LocaleCode } from "@scheniders/shared";
import { formatPrice, formatPriceParts } from "../helpers/format";
import { isOptimizableImageHost } from "../helpers/image";
import { readsRtl } from "../helpers/reading";
import { cn, PRESSABLE } from "../helpers/utils";
import { useFocusTrap } from "../helpers/use-focus-trap";
import { buildDealView, clockText } from "./deal-model";
import { ds } from "./deal-strings";
import type { DealCopy, DealScreen } from "./deal-view";
import type { Offer } from "./offer";

/** The store colours and fonts the sheet uses, copied from the section. */
const BRAND_VARS = [
  "--bk-ink",
  "--bk-ink-soft",
  "--bk-primary",
  "--bk-on-primary",
  "--bk-surface",
  "--bk-surface-alt",
  "--bk-font-body",
  "--bk-font-display",
] as const;

/** The store's colours as they apply where the section sits. */
function useBrandVars(anchor: RefObject<HTMLSpanElement | null>): CSSProperties {
  const [vars, setVars] = useState<CSSProperties>({});
  useLayoutEffect(() => {
    const el = anchor.current;
    if (!el) return;
    const style = getComputedStyle(el);
    const out: Record<string, string> = {};
    for (const name of BRAND_VARS) {
      const v = style.getPropertyValue(name).trim();
      if (v) out[name] = v;
    }
    setVars(out as CSSProperties);
  }, [anchor]);
  return vars;
}

/** Milliseconds left until `deadline`, ticking once a second. */
function useMsLeft(deadline: number): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);
  return deadline - now;
}

function CheckIcon({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="11" fill="#1f9d63" />
      <path d="M7 12.5l3.2 3L17 9" fill="none" style={{ stroke: "var(--bk-surface-alt, #ffffff)" }} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function ClockIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
      <circle cx="12" cy="13" r="8" />
      <path d="M12 9v4l2 2M9 2h6" />
    </svg>
  );
}

const INK = "var(--bk-ink, #1a1a1a)";
const SOFT = "var(--bk-ink-soft, #5b5b5b)";
const BUTTON: CSSProperties = {
  background: "var(--bk-primary, #1a1a1a)",
  color: "var(--bk-on-primary, #ffffff)",
};

export function DealCard({
  offer,
  locale,
  copy,
  deadline,
  screen,
  busy,
  ended = false,
  error,
  onAccept,
  onDecline,
  onExpire,
  onDone,
}: {
  /** The offer this screen sells: the deal, or its last chance. */
  offer: Offer;
  locale: LocaleCode;
  copy: DealCopy;
  /** Local-clock ms when the server stops accepting the deal. */
  deadline: number;
  screen: DealScreen;
  busy: boolean;
  /** The server said the deal is gone: the yes stays off, the no leaves. */
  ended?: boolean;
  error: string | null;
  onAccept: () => void;
  onDecline: () => void;
  onExpire: () => void;
  /** The shopper closes the "added" screen. */
  onDone: () => void;
}) {
  const anchor = useRef<HTMLSpanElement>(null);
  const brand = useBrandVars(anchor);
  const msLeft = useMsLeft(deadline);
  const expired = msLeft <= 0;
  const added = screen.kind === "added";
  useEffect(() => {
    if (expired && !added) onExpire();
  }, [expired, added, onExpire]);

  // The thank-you page underneath must not scroll behind the sheet.
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);

  // Escape is the "no thanks" (or, once added, the way out).
  const dialog = useRef<HTMLDivElement>(null);
  useFocusTrap(dialog, screen.kind, () => {
    if (added) onDone();
    else if (!busy) onDecline();
  });

  const rtl = readsRtl(locale);
  const row = cn("flex items-center", rtl && "flex-row-reverse");
  const text = rtl ? "text-right" : "text-left";
  const view = buildDealView(offer, locale);
  const price = formatPriceParts(offer.offer_price, locale);
  const was = offer.compare_at_price ?? offer.base_price;
  const clock = clockText(msLeft);
  const amountOnly = (n: number) => formatPriceParts(n, "en").amount;
  const acceptLabel =
    screen.kind === "last"
      ? ds("lastAccept", locale)
      : copy.acceptLabel.split("{name}").join(offer.name).split("{price}").join(amountOnly(offer.offer_price));
  const blurb = view.lead ?? offer.description;

  const photo = (size: number) =>
    offer.image_url ? (
      <span className="relative shrink-0 overflow-hidden rounded-xl bg-black/5" style={{ width: size, height: size }}>
        <Image
          src={offer.image_url}
          alt=""
          fill
          sizes={`${size}px`}
          unoptimized={!isOptimizableImageHost(offer.image_url)}
          className="object-cover"
        />
      </span>
    ) : null;

  const sheet = (
    <div
      ref={dialog}
      role="dialog"
      aria-modal="true"
      aria-labelledby="deal-card-title"
      data-layer="post-purchase-deal-card"
      className="fixed inset-0 z-[70] flex items-end justify-center bg-black/55"
      style={{ ...brand, fontFamily: "var(--bk-font-body, inherit)" }}
    >
      <div
        className="flex max-h-[92vh] w-full max-w-md flex-col gap-4 overflow-y-auto overscroll-contain rounded-t-3xl px-5 pb-[max(16px,env(safe-area-inset-bottom))] pt-4"
        style={{ background: "var(--bk-surface-alt, #ffffff)", color: INK }}
      >
        <div className={cn(row, "justify-between gap-2 text-sm")}>
          <span className={cn(row, "gap-1.5 font-semibold")} dir="auto">
            <CheckIcon />
            {ds("orderIn", locale)}
          </span>
          {!added && (
            <span
              className={cn(row, "gap-1 rounded-full px-2.5 py-1 font-bold tabular-nums")}
              style={{ background: "rgba(0,0,0,0.06)" }}
              aria-label={`${ds("endsIn", locale)} ${clock}`}
            >
              <ClockIcon />
              {clock}
            </span>
          )}
        </div>

        {screen.kind === "added" ? (
          <>
            <h2 id="deal-card-title" className={cn("text-2xl font-bold leading-tight", text)} dir="auto" style={{ fontFamily: "var(--bk-font-display, inherit)" }}>
              {ds("addedTitle", locale)}
            </h2>
            <div className={cn(row, "gap-3")}>
              {photo(64)}
              <span className={cn("flex min-w-0 flex-1 flex-col gap-1", text)}>
                <span className="font-semibold" dir="auto">{offer.name}</span>
                <span className={row}>
                  <span className="rounded-full px-2.5 py-0.5 text-xs font-bold" style={BUTTON} dir="auto">
                    {ds("addedNew", locale)}
                  </span>
                </span>
              </span>
              <span className="whitespace-nowrap font-bold tabular-nums">{formatPrice(offer.offer_price, locale)}</span>
            </div>
            <div className={cn(row, "justify-between gap-3 border-t border-black/10 pt-3")}>
              <span className="text-sm" style={{ color: SOFT }} dir="auto">{ds("addedTotal", locale)}</span>
              <span className="whitespace-nowrap text-2xl font-bold tabular-nums">{formatPrice(screen.total, locale)}</span>
            </div>
            <p className={cn("text-sm", text)} style={{ color: SOFT }} dir="auto">{ds("addedCash", locale)}</p>
            <button type="button" onClick={onDone} className={cn("h-14 rounded-2xl text-lg font-bold", PRESSABLE)} style={BUTTON} dir="auto">
              {ds("addedDone", locale)}
            </button>
          </>
        ) : (
          <>
            <div className={cn("flex flex-col gap-1", text)}>
              {screen.kind === "main" ? (
                <>
                  {copy.badge && (
                    <span className={row}>
                      <span className="rounded-full px-2.5 py-0.5 text-xs font-bold" style={BUTTON} dir="auto">
                        {copy.badge}
                      </span>
                    </span>
                  )}
                  {copy.eyebrow && (
                    <span className="text-sm" style={{ color: SOFT }} dir="auto">{copy.eyebrow}</span>
                  )}
                  <h2 id="deal-card-title" className="text-2xl font-bold leading-tight text-balance" dir="auto" style={{ fontFamily: "var(--bk-font-display, inherit)" }}>
                    {copy.headline}
                  </h2>
                </>
              ) : (
                <>
                  <h2 id="deal-card-title" className="text-2xl font-bold leading-tight" dir="auto" style={{ fontFamily: "var(--bk-font-display, inherit)" }}>
                    {ds("lastTitle", locale)}
                  </h2>
                  {copy.lastSub && <p className="text-sm" style={{ color: SOFT }} dir="auto">{copy.lastSub}</p>}
                </>
              )}
            </div>

            <div className={cn(row, "items-start gap-3 rounded-2xl border border-black/10 p-3")}>
              {photo(88)}
              <div className={cn("flex min-w-0 flex-1 flex-col gap-1", text)}>
                <span className="font-semibold" dir="auto">{offer.name}</span>
                {blurb && (
                  <span className="line-clamp-2 text-sm" style={{ color: SOFT }} dir="auto">{blurb}</span>
                )}
                <span className={cn(row, "flex-wrap items-baseline gap-x-2 gap-y-1")}>
                  <span className="whitespace-nowrap">
                    <span className="text-3xl font-bold leading-none tabular-nums">{price.amount}</span>{" "}
                    <span className="text-sm font-semibold">{price.currency}</span>
                  </span>
                  {was > offer.offer_price && (
                    <span className="whitespace-nowrap text-sm line-through tabular-nums" style={{ color: SOFT }}>
                      {formatPrice(was, locale)}
                    </span>
                  )}
                </span>
                {view.save > 0 && (
                  <span className={row}>
                    <span className="rounded-full px-2.5 py-0.5 text-xs font-bold" style={BUTTON} dir="auto">
                      {ds("save", locale, { amount: amountOnly(view.save) })}
                    </span>
                  </span>
                )}
              </div>
            </div>

            {screen.kind === "last" && (
              <div className={cn(row, "justify-between text-sm")}>
                <span style={{ color: SOFT }} dir="auto">{ds("lastPriceBack", locale)}</span>
                <span className="whitespace-nowrap font-bold tabular-nums">{formatPrice(offer.base_price, locale)}</span>
              </div>
            )}

            <div className={cn(row, "justify-between gap-3 rounded-xl px-3 py-2.5 text-sm")} style={{ background: "rgba(0,0,0,0.05)" }}>
              <span dir="auto">{ds("totalBecomes", locale)}</span>
              <span className="whitespace-nowrap font-bold tabular-nums">{formatPrice(offer.total_if_added, locale)}</span>
            </div>
            <p className={cn("text-xs", text)} style={{ color: SOFT }} dir="auto">{ds("stepCash", locale)}</p>

            <div className="flex flex-col gap-1">
              {error && (
                <p role="alert" className={cn("text-sm text-[#c2410c]", text)} dir="auto">{error}</p>
              )}
              <button
                type="button"
                onClick={onAccept}
                disabled={busy || expired || ended}
                aria-busy={busy}
                className={cn("h-14 rounded-2xl text-lg font-bold disabled:opacity-60", PRESSABLE)}
                style={BUTTON}
                dir="auto"
              >
                {acceptLabel}
              </button>
              <button
                type="button"
                onClick={onDecline}
                disabled={busy}
                className={cn("min-h-11 text-sm underline underline-offset-4", PRESSABLE)}
                style={{ color: SOFT }}
                dir="auto"
              >
                {screen.kind === "last" ? ds("lastDecline", locale) : ds("skip", locale)}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );

  return (
    <>
      {/* Where the section sits: the store's colours are read here. */}
      <span ref={anchor} hidden />
      {createPortal(sheet, document.body)}
    </>
  );
}
