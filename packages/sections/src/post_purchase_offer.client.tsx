"use client";

import { useCallback, useEffect, useState } from "react";
import Image from "next/image";
import { resolveI18n, type LocaleCode } from "@scheniders/shared";
import type { Props } from "./post_purchase_offer";
import type { ClientSectionContext } from "./_types";
import { BentoCard, ChunkyButton, Section } from "./helpers/primitives";
import { formatPrice } from "./helpers/format";
import { isOptimizableImageHost } from "./helpers/image";
import { cn, PRESSABLE } from "./helpers/utils";
import { ORDER_UPDATED_EVENT, releaseDealCover } from "./helpers/deal-cover";
import { DEAL_COPY_DEFAULTS } from "./post_purchase_offer/deal-copy";
import { DealOverlay, type DealCopy } from "./post_purchase_offer/deal-view";
import { ds } from "./post_purchase_offer/deal-strings";
import type { Offer } from "./post_purchase_offer/offer";

/** Same stash the confirmation section reads; only the fields needed here. */
const STASH_KEY = "schn:last-order";
const STASH_TTL_MS = 60 * 60 * 1000;
const PROOF_HEADER = "x-upsell-proof";

interface Proof {
  order_id: string;
  upsell_token: string;
}

/** The proof the checkout response stashed, or null. sessionStorage throws in
 *  some privacy modes and blocked-storage browsers; that is "no proof", which
 *  renders no offer — the same outcome as a shopper who never ordered. */
function readProof(now: number): Proof | null {
  let raw: string | null;
  try {
    raw = window.sessionStorage.getItem(STASH_KEY);
  } catch {
    return null;
  }
  if (!raw) return null;
  let v: unknown;
  try {
    v = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!v || typeof v !== "object") return null;
  const o = v as Record<string, unknown>;
  if (typeof o.ts !== "number" || now - o.ts > STASH_TTL_MS) return null;
  if (typeof o.order_id !== "string" || typeof o.upsell_token !== "string") return null;
  return { order_id: o.order_id, upsell_token: o.upsell_token };
}

/** A deal the shopper said no to twice stays closed for this order, even on
 *  a reload: the page promised it would not come back. */
function dealDeclined(orderId: string): boolean {
  try {
    const raw = window.sessionStorage.getItem(STASH_KEY);
    const stash = raw ? (JSON.parse(raw) as Record<string, unknown>) : null;
    return stash?.deal_declined === orderId;
  } catch {
    return false;
  }
}

function recordDealDeclined(orderId: string): void {
  try {
    const raw = window.sessionStorage.getItem(STASH_KEY);
    if (!raw) return;
    const stash = JSON.parse(raw) as Record<string, unknown>;
    window.sessionStorage.setItem(STASH_KEY, JSON.stringify({ ...stash, deal_declined: orderId }));
  } catch (e) {
    console.warn("[post_purchase_offer] could not remember the declined deal", e);
  }
}

/** Keep the thank-you recap honest after an accept: the new line (marked
 *  new), the server's total and delivery fee go in the stash, and the
 *  confirmation section redraws from it at once and on a reload. Storage
 *  failures leave the old recap, which the order itself (and the merchant's
 *  call) corrects. */
function recordAccepted(offer: Offer, added: Added): void {
  try {
    const raw = window.sessionStorage.getItem(STASH_KEY);
    if (!raw) return;
    const stash = JSON.parse(raw) as Record<string, unknown>;
    const items = Array.isArray(stash.items) ? stash.items : [];
    window.sessionStorage.setItem(
      STASH_KEY,
      JSON.stringify({
        ...stash,
        items: [...items, { name: offer.name, variant: null, qty: 1, price: offer.offer_price, is_new: true }],
        total: added.total,
        ...(added.deliveryFee !== null ? { delivery_fee: added.deliveryFee } : {}),
        deal_pending: false,
      }),
    );
  } catch (e) {
    console.warn("[post_purchase_offer] could not update the order recap", e);
    return;
  }
  window.dispatchEvent(new Event(ORDER_UPDATED_EVENT));
}

/** No deal is on its way any more (none came, it closed, or it was
 *  answered): a reload opens on the receipt, with no cover. */
function recordDealSettled(): void {
  try {
    const raw = window.sessionStorage.getItem(STASH_KEY);
    if (!raw) return;
    const stash = JSON.parse(raw) as Record<string, unknown>;
    if (stash.deal_pending !== true) return;
    window.sessionStorage.setItem(STASH_KEY, JSON.stringify({ ...stash, deal_pending: false }));
  } catch (e) {
    console.warn("[post_purchase_offer] could not settle the deal flag", e);
  }
}

interface Added {
  total: number;
  /** The delivery fee as the server recorded it after the add. */
  deliveryFee: number | null;
}

interface OffersBody {
  offers?: Offer[];
  /** The order total as it stands. */
  order_total?: number;
  /** The server's clock (ms), to run the deal's countdown against. */
  server_now?: number;
}

type Phase =
  | { kind: "idle" }
  | { kind: "offering"; offers: Offer[]; index: number; busy: boolean; error: string | null }
  | {
      kind: "deal";
      offer: Offer;
      /** Local-clock ms of the server's closing time. */
      deadline: number;
      orderTotal: number | null;
      screen: "main" | "last" | "added";
      /** The order total after a yes (the "added" screen). */
      newTotal: number | null;
      busy: boolean;
      error: string | null;
    }
  | { kind: "accepted"; total: number }
  | { kind: "done" };

export function PostPurchaseOfferRender({
  props,
  ctx,
}: {
  props: Props;
  ctx: ClientSectionContext;
}) {
  const locale = ctx.runtime.locale as LocaleCode;
  const [proof, setProof] = useState<Proof | null>(null);
  const [phase, setPhase] = useState<Phase>({ kind: "idle" });

  // The proof lives only in this browser's session; nothing renders on the
  // server, so a shared thank-you link shows no offer to anyone else.
  useEffect(() => {
    const found = readProof(Date.now());
    // No proof, no offer: lift the deal cover the <head> script may have put
    // up (helpers/deal-cover).
    if (!found) releaseDealCover();
    setProof(found);
  }, []);

  // The cover holds the screen only until this section knows: the deal is
  // up (it sits above the cover), or there is none. Past the deal, a reload
  // opens on the receipt.
  useEffect(() => {
    if (phase.kind === "idle") return;
    releaseDealCover();
    if (phase.kind !== "deal") recordDealSettled();
  }, [phase.kind]);

  useEffect(() => {
    if (!proof) return;
    let cancelled = false;
    fetch(`/api/checkout/orders/${proof.order_id}/upsell`, {
      headers: { [PROOF_HEADER]: proof.upsell_token },
    })
      .then((r) => (r.ok ? (r.json() as Promise<OffersBody>) : { offers: [] }))
      .then((body: OffersBody) => {
        if (cancelled) return;
        const all = body.offers ?? [];
        const deal = all[0]?.kind === "deal" ? all[0] : null;
        if (deal?.expires_at && !dealDeclined(proof.order_id)) {
          // The countdown runs on this device's clock, set from the server's
          // own "now", so a phone whose clock is off still shows the real
          // time left.
          const serverNow = typeof body.server_now === "number" ? body.server_now : Date.now();
          const deadline = Date.now() + (Date.parse(deal.expires_at) - serverNow);
          setPhase({
            kind: "deal",
            offer: deal,
            deadline,
            orderTotal: typeof body.order_total === "number" ? body.order_total : null,
            screen: "main",
            newTotal: null,
            busy: false,
            error: null,
          });
          return;
        }
        const offers = all.filter((o) => o.kind !== "deal").slice(0, props.max_offers);
        setPhase(
          offers.length
            ? { kind: "offering", offers, index: 0, busy: false, error: null }
            : { kind: "done" },
        );
      })
      .catch((e: unknown) => {
        // An offer is optional: on a network failure the thank-you page
        // simply shows none. The order is already placed and unaffected.
        console.warn("[post_purchase_offer] offers unavailable", e);
        if (!cancelled) setPhase({ kind: "done" });
      });
    return () => {
      cancelled = true;
    };
  }, [proof, props.max_offers]);

  const closeDeal = useCallback(() => setPhase({ kind: "done" }), []);

  if (!proof || phase.kind === "idle" || phase.kind === "done") return null;

  const t = (s: Parameters<typeof resolveI18n>[0]) => resolveI18n(s, locale);

  const post = async (productId: string) => {
    const r = await fetch(`/api/checkout/orders/${proof.order_id}/upsell`, {
      method: "POST",
      headers: { "content-type": "application/json", [PROOF_HEADER]: proof.upsell_token },
      body: JSON.stringify({ product_id: productId }),
    });
    const body = (await r.json()) as { success?: boolean; total?: number; delivery_fee?: number };
    if (!r.ok || !body.success || typeof body.total !== "number") return null;
    return {
      total: body.total,
      deliveryFee: typeof body.delivery_fee === "number" ? body.delivery_fee : null,
    } satisfies Added;
  };

  if (phase.kind === "deal") {
    const copy: DealCopy = {
      badge: t(props.deal_badge_i18n ?? DEAL_COPY_DEFAULTS.deal_badge_i18n),
      eyebrow: t(props.deal_eyebrow_i18n ?? DEAL_COPY_DEFAULTS.deal_eyebrow_i18n),
      headline: t(props.deal_headline_i18n ?? DEAL_COPY_DEFAULTS.deal_headline_i18n),
      storePriceLabel: t(props.deal_store_price_label_i18n ?? DEAL_COPY_DEFAULTS.deal_store_price_label_i18n),
      hookTitle: t(props.deal_hook_title_i18n ?? DEAL_COPY_DEFAULTS.deal_hook_title_i18n),
      acceptLabel: t(props.deal_accept_label_i18n ?? DEAL_COPY_DEFAULTS.deal_accept_label_i18n),
      lastSub: t(props.deal_last_sub_i18n ?? DEAL_COPY_DEFAULTS.deal_last_sub_i18n),
    };
    const acceptDeal = async () => {
      setPhase({ ...phase, busy: true, error: null });
      try {
        const added = await post(phase.offer.product_id);
        if (added !== null) {
          recordAccepted(phase.offer, added);
          // Show what was added and the new total before the receipt.
          setPhase({ ...phase, screen: "added", newTotal: added.total, busy: false, error: null });
          return;
        }
        // The window closed or the order moved on: retrying cannot help.
        setPhase({ kind: "done" });
      } catch (e) {
        console.warn("[post_purchase_offer] deal accept failed", e);
        setPhase({ ...phase, busy: false, error: ds("addError", locale) });
      }
    };
    const finishDeal = () => {
      setPhase({ kind: "accepted", total: phase.newTotal ?? 0 });
      // Back to the top, where the receipt now shows the new line and total.
      window.scrollTo({ top: 0 });
    };
    const declineDeal = () => {
      if (phase.screen === "main") {
        setPhase({ ...phase, screen: "last", error: null });
        return;
      }
      recordDealDeclined(proof.order_id);
      setPhase({ kind: "done" });
    };
    return (
      <DealOverlay
        offer={phase.offer}
        locale={locale}
        copy={copy}
        deadline={phase.deadline}
        orderTotal={phase.orderTotal}
        screen={phase.screen}
        newTotal={phase.newTotal}
        busy={phase.busy}
        error={phase.error}
        onAccept={acceptDeal}
        onDecline={declineDeal}
        onExpire={closeDeal}
        onDone={finishDeal}
      />
    );
  }

  if (phase.kind === "accepted") {
    return (
      <Section density="dense">
        <BentoCard bg="mint" size="sm" className="p-bk-md text-center">
          <p className="font-display text-base font-black text-bk-ink" role="status">
            {t(props.accepted_i18n).replace("{total}", formatPrice(phase.total, locale))}
          </p>
        </BentoCard>
      </Section>
    );
  }

  const offer = phase.offers[phase.index];
  if (!offer) return null;

  const decline = () => {
    // The downsell: next-best offer, until the merchant's cap.
    const next = phase.index + 1;
    setPhase(next < phase.offers.length ? { ...phase, index: next, error: null } : { kind: "done" });
  };

  const accept = async () => {
    setPhase({ ...phase, busy: true, error: null });
    try {
      const added = await post(offer.product_id);
      if (added !== null) {
        recordAccepted(offer, added);
        setPhase({ kind: "accepted", total: added.total });
        return;
      }
      // The order moved on (ops touched it, the window closed, stock went).
      // Retrying cannot help, so stop offering.
      setPhase({ kind: "done" });
    } catch (e) {
      console.warn("[post_purchase_offer] accept failed", e);
      setPhase({
        ...phase,
        busy: false,
        error: t({ en: "Couldn't add it. Your order is unchanged.", ar: "ما كدرنا نضيفها. طلبك مثل ما هو." }),
      });
    }
  };

  return (
    <Section density="dense">
      <BentoCard bg="butter" size="sm" className="p-bk-md" data-layer="post-purchase-offer">
        <p className="mb-bk-2xs font-label text-[11px] font-bold uppercase tracking-[0.15em] text-bk-ink-soft">
          {t(props.eyebrow_i18n).replace("{discount}", String(offer.discount_percentage))}
        </p>
        <h2 className="font-display text-lg font-black text-bk-ink text-balance">
          {offer.headline || t(props.heading_i18n)}
        </h2>
        <div className="mt-bk-sm flex items-center gap-bk-sm">
          {offer.image_url && (
            <span className="relative h-16 w-16 shrink-0 overflow-hidden rounded-bk-input">
              <Image
                src={offer.image_url}
                alt=""
                fill
                sizes="64px"
                unoptimized={!isOptimizableImageHost(offer.image_url)}
                className="object-cover"
              />
            </span>
          )}
          <div className="min-w-0 flex-1">
            <p className="font-body text-sm font-bold text-bk-ink">{offer.name}</p>
            {offer.description && (
              <p className="font-body text-xs text-bk-ink-soft">{offer.description}</p>
            )}
            <p className="mt-0.5 flex items-baseline gap-1.5">
              <span className="font-display text-base font-black tabular-nums text-bk-ink">
                <bdi>{formatPrice(offer.offer_price, locale)}</bdi>
              </span>
              {offer.offer_price < offer.base_price && (
                <span className="font-body text-xs tabular-nums text-bk-ink-soft line-through">
                  <bdi>{formatPrice(offer.base_price, locale)}</bdi>
                </span>
              )}
            </p>
          </div>
        </div>
        {phase.error && (
          <p role="alert" className="mt-bk-xs font-body text-sm text-bk-danger">{phase.error}</p>
        )}
        <div className="mt-bk-md flex flex-col gap-bk-xs sm:flex-row">
          <ChunkyButton type="button" bg="pink" size="lg" onClick={accept} disabled={phase.busy} aria-busy={phase.busy}>
            {t(props.accept_label_i18n)}
          </ChunkyButton>
          <button
            type="button"
            onClick={decline}
            disabled={phase.busy}
            className={cn("min-h-11 px-bk-sm font-label text-sm text-bk-ink-soft underline hover:text-bk-ink", PRESSABLE)}
          >
            {t(props.decline_label_i18n)}
          </button>
        </div>
      </BentoCard>
    </Section>
  );
}
