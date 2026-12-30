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
import { useVoice } from "./helpers/voice";
import { resolveDealCopy } from "./post_purchase_offer/deal-copy";
import { DealOverlay, type DealScreen } from "./post_purchase_offer/deal-view";
import { DealCard } from "./post_purchase_offer/card-view";
import { useDealWords } from "./post_purchase_offer/deal-strings";
import { lastChanceAsOffer, type Offer } from "./post_purchase_offer/offer";

/** Same stash the confirmation section reads; only the fields needed here. */
const STASH_KEY = "schn:last-order";
const STASH_TTL_MS = 60 * 60 * 1000;
const PROOF_HEADER = "x-upsell-proof";

interface Proof {
  order_id: string;
  upsell_token: string;
}

type Stash = Record<string, unknown>;

/** The checkout's stash for this tab, or null when there is none or it does
 *  not parse. sessionStorage throws in some privacy modes and blocked-storage
 *  browsers; that reads as "no stash", the same as a shopper who never
 *  ordered here. */
function readStash(): Stash | null {
  try {
    const raw = window.sessionStorage.getItem(STASH_KEY);
    const v: unknown = raw ? JSON.parse(raw) : null;
    return v && typeof v === "object" ? (v as Stash) : null;
  } catch {
    return null;
  }
}

/** Write `change(stash)` back, when there is a stash and `change` returns
 *  one. False when nothing was written; a storage failure is logged with
 *  `what` and leaves the stash as it was. */
function updateStash(change: (stash: Stash) => Stash | null, what: string): boolean {
  const stash = readStash();
  const next = stash ? change(stash) : null;
  if (!next) return false;
  try {
    window.sessionStorage.setItem(STASH_KEY, JSON.stringify(next));
    return true;
  } catch (e) {
    console.warn(`[post_purchase_offer] could not ${what}`, e);
    return false;
  }
}

/** The proof the checkout response stashed, or null: no proof renders no
 *  offer. */
function readProof(now: number): Proof | null {
  const o = readStash();
  if (!o) return null;
  if (typeof o.ts !== "number" || now - o.ts > STASH_TTL_MS) return null;
  if (typeof o.order_id !== "string" || typeof o.upsell_token !== "string") return null;
  return { order_id: o.order_id, upsell_token: o.upsell_token };
}

/** A deal the shopper said no to twice stays closed for this order, even on
 *  a reload: the page promised it would not come back. */
const dealDeclined = (orderId: string): boolean => readStash()?.deal_declined === orderId;

const recordDealDeclined = (orderId: string): void => {
  updateStash((stash) => ({ ...stash, deal_declined: orderId }), "remember the declined deal");
};

/** Keep the thank-you recap honest after an accept: the new line (marked
 *  new), the server's total and delivery fee go in the stash, and the
 *  confirmation section redraws from it at once and on a reload. Storage
 *  failures leave the old recap, which the order itself (and the merchant's
 *  call) corrects. */
function recordAccepted(offer: Offer, added: Added): void {
  const written = updateStash((stash) => {
    const items = Array.isArray(stash.items) ? stash.items : [];
    return {
      ...stash,
      // A yes the server already had (a second tab, a retried tap) is on
      // the order once: only the total is refreshed, the line not repeated.
      items: added.alreadyAdded
        ? items
        : [...items, { name: offer.name, variant: null, image: offer.image_url ?? null, qty: 1, price: offer.offer_price, is_new: true }],
      total: added.total,
      ...(added.deliveryFee !== null ? { delivery_fee: added.deliveryFee } : {}),
      deal_pending: false,
    };
  }, "update the order recap");
  if (written) window.dispatchEvent(new Event(ORDER_UPDATED_EVENT));
}

/** The checkout said a deal is coming for this order (`deal_pending`), so
 *  the store is holding its WhatsApp confirmation for it. */
const dealWasPending = (): boolean => readStash()?.deal_pending === true;

/** The upsell route for this order, with the proof that this browser
 *  placed it. */
function upsellRequest(proof: Proof, init: RequestInit = {}): Promise<Response> {
  return fetch(`/api/checkout/orders/${proof.order_id}/upsell`, {
    ...init,
    headers: { "content-type": "application/json", [PROOF_HEADER]: proof.upsell_token },
  });
}

/** The "no" to the deal's main offer, when it has a last chance: the server
 *  records it (the last chance opens only after it) and says whether the
 *  last chance is still on. False when it is not, or the no did not land. */
async function declineMainOffer(proof: Proof): Promise<boolean> {
  try {
    const r = await upsellRequest(proof, { method: "POST", body: JSON.stringify({ declined: true, step: "main" }) });
    const body = (await r.json().catch(() => ({}))) as { last_chance?: boolean };
    return r.ok && body.last_chance === true;
  } catch (e) {
    console.warn("[post_purchase_offer] main no not sent", e);
    return false;
  }
}

/** The deal step is over without a yes (the final no, or the deal could not
 *  be loaded): the store may confirm the order now instead of at the end of
 *  the window. Best effort: if it never arrives, the confirmation still goes
 *  when the window closes. */
function sendDealDeclined(proof: Proof): void {
  upsellRequest(proof, { method: "POST", body: JSON.stringify({ declined: true }), keepalive: true }).catch(
    (e: unknown) => console.warn("[post_purchase_offer] decline not sent", e),
  );
}

/** Tries for the offers while the deal cover is up: a passing failure (5xx,
 *  the network) is asked again, twice. */
const OFFER_LOAD_RETRY_MS = [700, 1400] as const;

/** The offers for this order: the body, "none" when the server says there
 *  are none for it (an answer, such as 404), or null when it could not be
 *  asked. */
async function loadOffers(proof: Proof, isCancelled: () => boolean): Promise<OffersBody | null> {
  for (let attempt = 0; ; attempt += 1) {
    try {
      const r = await upsellRequest(proof);
      if (r.ok) return (await r.json()) as OffersBody;
      if (r.status < 500) return { offers: [] };
    } catch (e) {
      console.warn("[post_purchase_offer] offers request failed", e);
    }
    const wait = OFFER_LOAD_RETRY_MS[attempt];
    if (wait === undefined || isCancelled()) return null;
    await new Promise((resolve) => setTimeout(resolve, wait));
    if (isCancelled()) return null;
  }
}

/** No deal is on its way any more (none came, it closed, or it was
 *  answered): a reload opens on the receipt, with no cover. */
const recordDealSettled = (): void => {
  updateStash((stash) => (stash.deal_pending === true ? { ...stash, deal_pending: false } : null), "settle the deal flag");
};

interface Added {
  total: number;
  /** The delivery fee as the server recorded it after the add. */
  deliveryFee: number | null;
  /** The server already had this add-on on the order. */
  alreadyAdded: boolean;
}

/** The server's answer to a yes. "retry": a passing failure (503, or the
 *  network); the order is unchanged and the same tap may work. "closed":
 *  the offer is gone for this order (window over, order moved on, stock
 *  gone); asking again cannot help. */
type AcceptResult = { kind: "added"; added: Added } | { kind: "retry" } | { kind: "closed" };

interface OffersBody {
  offers?: Offer[];
  /** The order total as it stands. */
  order_total?: number;
  /** The server's clock (ms), to run the deal's countdown against. */
  server_now?: number;
}

type Phase =
  | { kind: "idle" }
  | {
      kind: "offering";
      offers: Offer[];
      index: number;
      busy: boolean;
      /** The server said this offer is gone: the page says so; only "no" is left. */
      ended: boolean;
      error: string | null;
    }
  | {
      kind: "deal";
      offer: Offer;
      /** Local-clock ms of the server's closing time. */
      deadline: number;
      orderTotal: number | null;
      screen: DealScreen;
      /** Which offer is on screen: the deal, or (after its "no") its last
       *  chance. */
      step: "main" | "last";
      busy: boolean;
      /** The server said the deal is gone for this order (window over,
       *  order moved on): the page says so, and only leaving is left. */
      ended: boolean;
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
  const voice = useVoice();
  const ds = useDealWords(locale);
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
    void loadOffers(proof, () => cancelled).then((body) => {
      if (cancelled) return;
      if (body === null) {
        // An offer is optional: the thank-you page shows none, and the order
        // is already placed. A store holding the confirmation for a deal
        // this page could not load is told to send it now.
        if (dealWasPending()) sendDealDeclined(proof);
        setPhase({ kind: "done" });
        return;
      }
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
          screen: { kind: "main" },
          step: "main",
          busy: false,
          ended: false,
          error: null,
        });
        return;
      }
      const offers = all.filter((o) => o.kind !== "deal").slice(0, props.max_offers);
      setPhase(
        offers.length
          ? { kind: "offering", offers, index: 0, busy: false, ended: false, error: null }
          : { kind: "done" },
      );
    });
    return () => {
      cancelled = true;
    };
  }, [proof, props.max_offers]);

  const closeDeal = useCallback(() => setPhase({ kind: "done" }), []);

  if (!proof || phase.kind === "idle" || phase.kind === "done") return null;

  const t = (s: Parameters<typeof resolveI18n>[0]) => resolveI18n(s, locale);

  const post = async (productId: string, placement?: "last_chance"): Promise<AcceptResult> => {
    let r: Response;
    try {
      r = await upsellRequest(proof, {
        method: "POST",
        body: JSON.stringify(placement ? { product_id: productId, placement } : { product_id: productId }),
      });
    } catch (e) {
      console.warn("[post_purchase_offer] accept request failed", e);
      return { kind: "retry" };
    }
    if (r.status >= 500) return { kind: "retry" };
    const body = (await r.json().catch(() => ({}))) as {
      success?: boolean;
      total?: number;
      delivery_fee?: number;
      already_added?: boolean;
    };
    if (!r.ok || !body.success || typeof body.total !== "number") return { kind: "closed" };
    return {
      kind: "added",
      added: {
        total: body.total,
        deliveryFee: typeof body.delivery_fee === "number" ? body.delivery_fee : null,
        alreadyAdded: body.already_added === true,
      },
    };
  };


  if (phase.kind === "deal") {
    // The merchant's words for this offer, then the section's, then the
    // defaults (post_purchase_offer/deal-copy).
    const copy = resolveDealCopy(phase.offer.copy, props, locale, voice);
    // The offer on screen: after the deal's "no", its last chance.
    const shown = (phase.step === "last" ? lastChanceAsOffer(phase.offer) : null) ?? phase.offer;
    const acceptDeal = async () => {
      setPhase({ ...phase, busy: true, error: null });
      const result = await post(shown.product_id, phase.step === "last" ? "last_chance" : undefined);
      if (result.kind === "added") {
        recordAccepted(shown, result.added);
        // Show what was added and the new total before the receipt.
        setPhase({ ...phase, screen: { kind: "added", total: result.added.total }, busy: false, error: null });
        return;
      }
      if (result.kind === "retry") {
        // Nothing was added; the deal stays up so the same tap can work.
        setPhase({ ...phase, busy: false, error: ds("addError") });
        return;
      }
      // The window closed or the order moved on: say so before the
      // receipt, which shows the order as it stands, without the add-on.
      setPhase({ ...phase, busy: false, ended: true, error: ds("dealEnded") });
    };
    const finishDeal = () => {
      if (phase.screen.kind !== "added") return;
      setPhase({ kind: "accepted", total: phase.screen.total });
      // Back to the top, where the receipt now shows the new line and total.
      window.scrollTo({ top: 0 });
    };
    const closeForGood = () => {
      recordDealDeclined(proof.order_id);
      setPhase({ kind: "done" });
    };
    const declineDeal = async () => {
      if (phase.ended) {
        setPhase({ kind: "done" });
        return;
      }
      if (phase.screen.kind === "main" && phase.offer.last_chance) {
        // The server records this no first: only then does it sell the last
        // chance. A no that does not land ends the step here (the server
        // confirms the order when its window closes).
        setPhase({ ...phase, busy: true, error: null });
        if (await declineMainOffer(proof)) {
          setPhase({ ...phase, screen: { kind: "last" }, step: "last", busy: false, error: null });
        } else {
          closeForGood();
        }
        return;
      }
      sendDealDeclined(proof);
      closeForGood();
    };
    const screenProps = {
      offer: shown,
      locale,
      copy,
      deadline: phase.deadline,
      screen: phase.screen,
      busy: phase.busy,
      ended: phase.ended,
      error: phase.error,
      onAccept: acceptDeal,
      onDecline: declineDeal,
      onExpire: closeDeal,
      onDone: finishDeal,
    };
    return phase.offer.look === "story" ? (
      <DealOverlay {...screenProps} orderTotal={phase.orderTotal} />
    ) : (
      <DealCard {...screenProps} />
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
    setPhase(!phase.ended && next < phase.offers.length ? { ...phase, index: next, error: null } : { kind: "done" });
  };

  const accept = async () => {
    setPhase({ ...phase, busy: true, error: null });
    const result = await post(offer.product_id);
    if (result.kind === "added") {
      recordAccepted(offer, result.added);
      setPhase({ kind: "accepted", total: result.added.total });
      return;
    }
    if (result.kind === "retry") {
      setPhase({
        ...phase,
        busy: false,
        error: voice(
          t({
            en: "Couldn't add it. Your order is unchanged.",
            ar: "ما كدرنا نضيفها. طلبك مثل ما هو.",
            ku: "نەمانتوانی زیادی بکەین. داواکارییەکەت وەک خۆیەتی.",
          }),
        ),
      });
      return;
    }
    // The order moved on (ops touched it, the window closed, stock went):
    // say so, and leave only "no thanks", which closes the card.
    setPhase({ ...phase, busy: false, ended: true, error: ds("dealEnded") });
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
          <ChunkyButton type="button" bg="pink" size="lg" onClick={accept} disabled={phase.busy || phase.ended} aria-busy={phase.busy}>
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
