"use client";

// The fixed-price deal, full screen over the thank-you page: the approved
// "deal page" (hero, price ladder, the product's own facts and notes, cash
// on delivery, a pinned gold button with a "no thanks" under it) and, after
// one "no", the last-chance screen (its own product and price, named). After a yes it shows
// what was added and the order's new total, until the shopper closes it. The clock counts to the server's closing time;
// at zero the page closes, and the server refuses the add from then on.
//
// It is portalled to <body>: the section sits below the fold, where the
// store wraps sections in `content-visibility: auto` (containment) and a
// scroll reveal (opacity 0 + transform). Either one makes the section box,
// not the screen, the home of a `position: fixed` child, so without the
// portal the deal stayed invisible until the shopper scrolled down to it.

import { useEffect, useRef, useState } from "react";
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
import type { Offer } from "./offer";

export interface DealCopy {
  badge: string;
  eyebrow: string;
  headline: string;
  storePriceLabel: string;
  hookTitle: string;
  acceptLabel: string;
  lastSub: string;
}

/** The page: espresso brown (Ali's pick, 7 Dec), warm under any perfume
 *  photo, with the gold price and button on top. */
const PAGE_BG = "#1d130e";

const amountOnly = (n: number) => formatPriceParts(n, "en").amount;

/** Milliseconds left until `deadline`, ticking once a second. */
function useMsLeft(deadline: number): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);
  return deadline - now;
}

function ClockIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#e8c677" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
      <circle cx="12" cy="13" r="8" />
      <path d="M12 9v4l2 2M9 2h6" />
    </svg>
  );
}

function CheckBadge({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="11" fill="#2fb87c" />
      <path d="M7 12.5l3.2 3L17 9" fill="none" stroke="#f4efe4" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

const STEP_ICONS = [
  "M12 5v14M5 12h14",
  "M3 7h11v9H3zM14 10h4l3 3v3h-7",
  "M3 6h18v12H3zM12 9.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 1 0 0-5",
] as const;

/** Which screen the deal shows. Only "added" has the order's new total,
 *  from the server's answer to the yes. */
export type DealScreen = { kind: "main" } | { kind: "last" } | { kind: "added"; total: number };

export function DealOverlay({
  offer,
  locale,
  copy,
  deadline,
  orderTotal,
  screen,
  busy,
  ended = false,
  error,
  onAccept,
  onDecline,
  onExpire,
  onDone,
}: {
  offer: Offer;
  locale: LocaleCode;
  copy: DealCopy;
  /** Local-clock ms when the server stops accepting the deal. */
  deadline: number;
  /** The order total as it stands, to tell whether delivery changes. */
  orderTotal: number | null;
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
  const msLeft = useMsLeft(deadline);
  const expired = msLeft <= 0;
  // Once added, the clock no longer matters: the screen stays until closed.
  const added = screen.kind === "added";
  useEffect(() => {
    if (expired && !added) onExpire();
  }, [expired, added, onExpire]);

  // The thank-you page underneath must not scroll behind the deal.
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
  const view = buildDealView(offer, locale);
  const clock = clockText(msLeft);
  const price = formatPriceParts(offer.offer_price, locale);
  const row = cn("flex items-center", rtl && "flex-row-reverse");
  const text = rtl ? "text-right" : "text-left";
  const noExtraDelivery = orderTotal !== null && offer.total_if_added <= orderTotal + offer.offer_price;
  const accept = copy.acceptLabel
    .split("{name}").join(offer.name)
    .split("{price}").join(amountOnly(offer.offer_price));

  const hero = (
    <div className="relative h-[300px] shrink-0">
      {offer.image_url && (
        <Image
          src={offer.image_url}
          alt={offer.name}
          fill
          priority
          sizes="100vw"
          unoptimized={!isOptimizableImageHost(offer.image_url)}
          className="object-cover"
        />
      )}
      <div
        className="absolute inset-0"
        style={{ background: `linear-gradient(180deg, rgba(29,19,14,0.6) 0%, rgba(29,19,14,0) 32%, rgba(29,19,14,0.15) 55%, ${PAGE_BG} 100%)` }}
      />
      <div className={cn(row, "absolute inset-x-0 top-0 justify-between gap-2 px-4 py-3")}>
        <span className={cn(row, "gap-2 text-sm font-semibold")} dir="auto">
          <CheckBadge />
          {ds("orderIn", locale)}
        </span>
        <span className={cn(row, "gap-1.5 rounded-full border border-[#e8c677] bg-[rgba(29,19,14,0.78)] px-3 py-1")}>
          <ClockIcon />
          <span className="font-display text-sm font-bold tabular-nums" aria-label={`${ds("endsIn", locale)} ${clock}`}>
            {clock}
          </span>
        </span>
      </div>
      {copy.badge && screen.kind === "main" && (
        <div
          className={cn(
            "absolute top-14 -rotate-6 rounded-md border-2 border-[#e8c677] px-3 py-1 font-display text-sm font-bold text-[#e8c677]",
            rtl ? "left-4" : "right-4",
          )}
          dir="auto"
        >
          {copy.badge}
        </div>
      )}
    </div>
  );

  const errorLine = error && (
    <p role="alert" className={cn("text-sm text-[#ff9b8a]", text)} dir="auto">
      {error}
    </p>
  );

  return createPortal(
    <div
      ref={dialog}
      role="dialog"
      aria-modal="true"
      aria-labelledby="deal-headline"
      data-layer="post-purchase-deal"
      className="fixed inset-0 z-[70] overflow-y-auto overscroll-contain text-[#f4efe4]"
      style={{ background: PAGE_BG }}
    >
      {screen.kind === "main" ? (
        <div className="mx-auto flex min-h-full max-w-md flex-col pb-52">
          <div className="relative">
            {hero}
            <div className={cn("absolute inset-x-0 bottom-4 flex flex-col gap-1 px-5", text)}>
              {copy.eyebrow && (
                <span className="text-sm font-semibold text-[#e8c677]" dir="auto">{copy.eyebrow}</span>
              )}
              <h1 id="deal-headline" className="font-display text-[28px] font-bold leading-tight text-balance" dir="auto">
                {copy.headline}
              </h1>
            </div>
          </div>

          <div className="flex flex-col gap-5 px-5 pt-2">
            <div className="flex flex-col gap-2 rounded-2xl border border-[#e8c677] bg-[#2b1d15] p-4">
              <div className={cn(row, "justify-between gap-3")}>
                <span className="text-[15px] font-semibold" dir="auto">{offer.name}</span>
                <span className={cn(row, "items-baseline gap-1.5 whitespace-nowrap text-[#e8c677]")}>
                  <span className="font-display text-[44px] font-bold leading-none tabular-nums">{price.amount}</span>
                  <span className="text-[15px] font-semibold">{price.currency}</span>
                </span>
              </div>
              {view.save > 0 && (
                <div className={cn(row, "justify-between gap-3 border-t border-[#4a3427] pt-2 text-sm")}>
                  <span className="whitespace-nowrap text-[#cdbba9] line-through tabular-nums">
                    {formatPrice(offer.compare_at_price ?? offer.base_price, locale)}
                  </span>
                  <span className="rounded-full bg-[#2fb87c] px-3 py-0.5 font-bold text-[#06140c]" dir="auto">
                    {ds("save", locale, { amount: amountOnly(view.save) })}
                  </span>
                </div>
              )}
            </div>

            <section className={cn("flex flex-col gap-3", text)}>
              <h2 className="font-display text-lg font-bold" dir="auto">{ds("ladderTitle", locale)}</h2>
              {view.ladder.map((r) => {
                const mine = r.key === "yours";
                const label =
                  r.key === "original" ? ds("ladderOriginal", locale) : r.key === "store" ? copy.storePriceLabel : ds("ladderYours", locale);
                return (
                  <div key={r.key} className="flex flex-col gap-1.5">
                    <div className={cn(row, "justify-between gap-3 text-sm")}>
                      <span className={mine ? "font-bold text-[#e8c677]" : "text-[#cdbba9]"} dir="auto">{label}</span>
                      <span
                        className={cn(
                          "whitespace-nowrap tabular-nums",
                          mine ? "font-bold text-[#e8c677]" : "text-[#cdbba9]",
                          r.key === "original" && "line-through",
                        )}
                      >
                        {formatPrice(r.amount, locale)}
                      </span>
                    </div>
                    <div className={cn("flex h-2.5 overflow-hidden rounded-md bg-[#2b1d15]", rtl && "justify-end")}>
                      <div
                        className="h-full rounded-md"
                        style={{
                          width: `${r.pct}%`,
                          background: mine ? "linear-gradient(90deg, #d9ad5b, #f3d995)" : r.key === "store" ? "#a08a77" : "#5b4535",
                        }}
                      />
                    </div>
                  </div>
                );
              })}
              <p className="text-[13px] text-[#cdbba9]" dir="auto">{ds("ladderNote", locale)}</p>
            </section>

            {(view.lead || view.facts.length > 0) && (
              <section className={cn("flex flex-col gap-3 rounded-2xl bg-[#2b1d15] p-4", text)}>
                {view.lead && (
                  <div className="flex flex-col gap-1">
                    {copy.hookTitle && (
                      <h2 className="font-display text-xl font-bold text-[#e8c677]" dir="auto">{copy.hookTitle}</h2>
                    )}
                    <p className="text-[15px] leading-relaxed" dir="auto">{view.lead}</p>
                  </div>
                )}
                {view.facts.length > 0 && (
                  <div className={cn(row, "items-stretch gap-2")}>
                    {view.facts.map((f) => (
                      <div key={f.key} className="flex min-w-0 flex-1 flex-col items-center gap-0.5 rounded-xl bg-[#1d130e] px-2 py-3 text-center">
                        <span className="font-display text-base font-bold tabular-nums text-[#e8c677]" dir="auto">{f.big}</span>
                        <span className="text-xs text-[#cdbba9]" dir="auto">{f.small}</span>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            )}

            {view.stages.length > 0 && (
              <section className={cn("flex flex-col gap-3", text)}>
                <h2 className="font-display text-lg font-bold" dir="auto">{ds("scentTitle", locale)}</h2>
                {view.stages.map((s) => (
                  <div key={s.key} className="flex flex-col gap-2 border-b border-[#4a3427] pb-3 last:border-b-0">
                    <div className={cn(row, "items-baseline gap-2")}>
                      <span className="font-bold text-[#e8c677]" dir="auto">{s.label}</span>
                      {s.hint && <span className="text-xs text-[#cdbba9]" dir="auto">{s.hint}</span>}
                    </div>
                    <div className={cn(row, "items-start gap-2")}>
                      {s.notes.slice(0, 3).map((n) => (
                        <div key={n.name} className="flex w-1/3 min-w-0 flex-col items-center gap-1 text-center">
                          {n.photo ? (
                            <span className="relative block aspect-square w-full overflow-hidden rounded-xl">
                              <Image src={n.photo} alt="" fill sizes="30vw" className="object-cover" />
                            </span>
                          ) : (
                            <span className="flex aspect-square w-full items-center justify-center rounded-xl bg-[#2b1d15] font-display text-2xl text-[#e8c677]">
                              {n.name.trim().charAt(0)}
                            </span>
                          )}
                          <span className="text-xs leading-tight" dir="auto">{n.name}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </section>
            )}

            <section className={cn("flex flex-col gap-1", text)}>
              <h2 className="font-display text-lg font-bold" dir="auto">{ds("codTitle", locale)}</h2>
              {(["stepSameOrder", noExtraDelivery ? "stepSameBoxFree" : "stepSameBox", "stepCash"] as const).map((k, i) => (
                <div key={k} className={cn(row, "gap-3 border-b border-[#4a3427] py-3 last:border-b-0")}>
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#2b1d15]">
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#e8c677" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d={STEP_ICONS[i]} />
                    </svg>
                  </span>
                  <span className="text-sm" dir="auto">{ds(k, locale)}</span>
                </div>
              ))}
            </section>

            <button
              type="button"
              onClick={onDecline}
              disabled={busy}
              className={cn("min-h-11 text-center text-sm text-[#cdbba9] underline", PRESSABLE)}
              dir="auto"
            >
              {view.save > 0 ? ds("declineSave", locale, { amount: amountOnly(view.save) }) : ds("lastDecline", locale)}
            </button>
          </div>

          <div
            className="fixed inset-x-0 bottom-0 z-[71] border-t border-[#4a3427] px-4 pb-[max(12px,env(safe-area-inset-bottom))] pt-3"
            style={{ background: PAGE_BG }}
          >
            <div className="mx-auto flex max-w-md flex-col gap-2">
              <div className={cn(row, "justify-between gap-2 text-[13px] text-[#cdbba9]")}>
                <span dir="auto">
                  {ds("totalBecomes", locale)}{" "}
                  <span className="whitespace-nowrap font-bold text-[#f4efe4] tabular-nums">{formatPrice(offer.total_if_added, locale)}</span>
                </span>
                <span className="whitespace-nowrap text-[#e8c677]" dir="auto">
                  {ds("endsIn", locale)} <span className="tabular-nums">{clock}</span>
                </span>
              </div>
              {errorLine}
              <button
                type="button"
                onClick={onAccept}
                disabled={busy || expired || ended}
                aria-busy={busy}
                className={cn(
                  "h-14 rounded-2xl font-display text-lg font-bold text-[#1b1305] shadow-[0_8px_22px_rgba(217,173,91,0.35)] disabled:opacity-70",
                  PRESSABLE,
                )}
                style={{ background: "linear-gradient(180deg, #f1d58e 0%, #d9ad5b 100%)" }}
                dir="auto"
              >
                {accept}
              </button>
              <button
                type="button"
                onClick={onDecline}
                disabled={busy}
                className={cn("min-h-10 text-center text-sm text-[#cdbba9] underline underline-offset-4", PRESSABLE)}
                dir="auto"
              >
                {ds("skip", locale)}
              </button>
            </div>
          </div>
        </div>
      ) : screen.kind === "added" ? (
        <div className="mx-auto flex min-h-full max-w-md flex-col justify-center gap-5 px-5 py-10">
          <div className="flex flex-col items-center gap-3 text-center">
            <CheckBadge size={56} />
            <h1 id="deal-headline" className="font-display text-[28px] font-bold leading-tight" dir="auto">
              {ds("addedTitle", locale)}
            </h1>
          </div>
          <div className="flex flex-col gap-3 rounded-2xl border border-[#e8c677] bg-[#2b1d15] p-4">
            <div className={cn(row, "gap-3")}>
              {offer.image_url && (
                <span className="relative h-14 w-14 shrink-0 overflow-hidden rounded-xl">
                  <Image
                    src={offer.image_url}
                    alt=""
                    fill
                    sizes="56px"
                    unoptimized={!isOptimizableImageHost(offer.image_url)}
                    className="object-cover"
                  />
                </span>
              )}
              <span className={cn("flex min-w-0 flex-1 flex-col gap-1", text)}>
                <span className="text-[15px] font-semibold" dir="auto">{offer.name}</span>
                <span className={cn(row, "gap-2")}>
                  <span className="rounded-full bg-[#2fb87c] px-2.5 py-0.5 text-xs font-bold text-[#06140c]" dir="auto">
                    {ds("addedNew", locale)}
                  </span>
                </span>
              </span>
              <span className="whitespace-nowrap font-display text-lg font-bold tabular-nums text-[#e8c677]">
                {formatPrice(offer.offer_price, locale)}
              </span>
            </div>
            <div className={cn(row, "justify-between gap-3 border-t border-[#4a3427] pt-3")}>
              <span className="text-sm text-[#cdbba9]" dir="auto">{ds("addedTotal", locale)}</span>
              <span className="whitespace-nowrap font-display text-[26px] font-bold leading-none tabular-nums">
                {formatPrice(screen.total, locale)}
              </span>
            </div>
            <p className={cn("text-sm text-[#cdbba9]", text)} dir="auto">{ds("addedCash", locale)}</p>
          </div>
          <button
            type="button"
            onClick={onDone}
            className={cn("h-14 rounded-2xl font-display text-lg font-bold text-[#1b1305] shadow-[0_8px_22px_rgba(217,173,91,0.35)]", PRESSABLE)}
            style={{ background: "linear-gradient(180deg, #f1d58e 0%, #d9ad5b 100%)" }}
            dir="auto"
          >
            {ds("addedDone", locale)}
          </button>
        </div>
      ) : (
        <div className="mx-auto flex min-h-full max-w-md flex-col">
          {hero}
          <div className="flex flex-1 flex-col gap-4 px-5 pb-[max(16px,env(safe-area-inset-bottom))]">
            <div className={cn("flex flex-col gap-1", text)}>
              <h1 id="deal-headline" className="font-display text-[27px] font-bold leading-tight" dir="auto">
                {ds("lastTitle", locale)}
              </h1>
              {copy.lastSub && <p className="text-sm text-[#cdbba9]" dir="auto">{copy.lastSub}</p>}
            </div>
            <div className="flex flex-col gap-2.5 rounded-2xl border border-[#e8c677] bg-[#2b1d15] p-4">
              <div className={cn(row, "justify-between gap-3")}>
                <span className="text-[15px] font-semibold" dir="auto">{offer.name}</span>
                <span className={cn(row, "items-baseline gap-1.5 whitespace-nowrap text-[#e8c677]")}>
                  <span className="font-display text-[44px] font-bold leading-none tabular-nums">{price.amount}</span>
                  <span className="text-[15px] font-semibold">{price.currency}</span>
                </span>
              </div>
              <div className={cn(row, "justify-between border-t border-[#4a3427] pt-2.5 text-sm")}>
                <span className="text-[#cdbba9]" dir="auto">{ds("lastPriceBack", locale)}</span>
                <span className="whitespace-nowrap font-bold tabular-nums">{formatPrice(offer.base_price, locale)}</span>
              </div>
              {offer.compare_at_price && offer.compare_at_price > offer.base_price && (
                <div className={cn(row, "justify-between text-sm")}>
                  <span className="text-[#cdbba9]" dir="auto">{ds("lastOriginal", locale)}</span>
                  <span className="whitespace-nowrap text-[#cdbba9] line-through tabular-nums">
                    {formatPrice(offer.compare_at_price, locale)}
                  </span>
                </div>
              )}
            </div>
            <div className={cn(row, "justify-between rounded-2xl bg-[#2b1d15] px-4 py-2.5")}>
              <span className="text-sm text-[#cdbba9]" dir="auto">{ds("totalBecomes", locale)}</span>
              <span className="whitespace-nowrap font-display text-lg font-bold tabular-nums">{formatPrice(offer.total_if_added, locale)}</span>
            </div>
            <div className="mt-auto flex flex-col gap-1">
              {errorLine}
              <button
                type="button"
                onClick={onAccept}
                disabled={busy || expired || ended}
                aria-busy={busy}
                className={cn("h-14 rounded-2xl font-display text-lg font-bold text-[#1b1305] shadow-[0_8px_22px_rgba(217,173,91,0.35)] disabled:opacity-70", PRESSABLE)}
                style={{ background: "linear-gradient(180deg, #f1d58e 0%, #d9ad5b 100%)" }}
                dir="auto"
              >
                {ds("lastAcceptName", locale, { name: offer.name })}
              </button>
              <button
                type="button"
                onClick={onDecline}
                disabled={busy}
                className={cn("min-h-11 text-sm text-[#cdbba9] underline", PRESSABLE)}
                dir="auto"
              >
                {ds("lastDecline", locale)}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>,
    document.body,
  );
}
