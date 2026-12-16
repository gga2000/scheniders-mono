// =====================================================================
// The offer engine — one rule set, every surface
// =====================================================================
// A merchant's offer is five parts: what it is on (scope), a condition, what
// the shopper gets (reward), where it shows, and when. This file prices a
// cart against a shop's offers. It is pure, so the product page, the cart,
// the order form and the checkout server all get the same answer, and the
// server's strict price check never contradicts what the shopper saw.
//
// The rules, in order:
//   1. An offer counts only while it is on and inside its dates.
//   2. Its scope picks the lines it touches: the whole store, a product
//      group, or chosen products. No line touched = the offer is skipped.
//   3. Its condition is measured on those lines at their price BEFORE any
//      offer (after quantity breaks), so an offer can never switch itself
//      off by lowering the total it is measured on.
//   4. A price reward (percent, amount, fixed price) gives a unit price for
//      each line it touches, rounded DOWN to 250 IQD, the smallest note, so
//      every total can be paid in cash and rounding favours the shopper.
//      Where several price offers touch a line, the lowest price wins.
//   5. A delivery reward (free, or a lower fee) lowers the delivery fee.
//      The lowest fee wins. It adds on top of a price offer.
//   6. An offer marked "does not combine" stands alone. The cart is priced
//      once with every combining offer and once with each such offer by
//      itself; the shopper gets whichever saves them the most.
//
// Nothing here can raise a price or a fee above what the cart had.
// =====================================================================
import type { GovernorateCode } from "./governorates";

/** The smallest IQD note. Offer prices land on a multiple of it. */
export const OFFER_PRICE_STEP_IQD = 250;

export type OfferScope =
  | { kind: "store" }
  | { kind: "group"; groupId: string }
  | { kind: "products"; productIds: readonly string[] };

export type OfferReward =
  | { kind: "percent"; value: number }
  | { kind: "amount"; value: number }
  | { kind: "fixed_price"; value: number }
  | { kind: "free_delivery" }
  | { kind: "delivery_fee"; value: number };

export interface OfferCondition {
  /** Touched lines' total (whole IQD) from which the offer holds. */
  minSubtotalIqd?: number | null;
  /** Touched lines' piece count from which the offer holds. */
  minPieces?: number | null;
  /** Only these governorates; empty or null = everywhere. */
  governorates?: readonly GovernorateCode[] | null;
}

export interface OfferRule {
  id: string;
  scope: OfferScope;
  condition: OfferCondition;
  reward: OfferReward;
  isActive: boolean;
  /** ISO time; null = no start. */
  startsAt: string | null;
  /** ISO time; null = no end. */
  endsAt: string | null;
  /** false = this offer never applies beside another one. */
  combines: boolean;
}

export interface OfferGroup {
  id: string;
  productIds: readonly string[];
}

export interface OfferCartLine {
  productId: string;
  /** Unit price before any offer: catalogue base, then the quantity break. */
  unitPrice: number;
  quantity: number;
}

export type OfferSkipReason = "off" | "dates" | "scope" | "condition" | "beaten" | "not_combined";

export interface OfferOutcome {
  /** One entry per input line, same order. */
  lines: Array<{ unitPrice: number; offerId: string | null }>;
  deliveryFee: number;
  deliveryOfferId: string | null;
  /** Whole IQD the shopper saves: goods plus delivery. */
  saved: number;
  appliedOfferIds: string[];
  skipped: Array<{ offerId: string; reason: OfferSkipReason }>;
}

export interface OfferCart {
  lines: readonly OfferCartLine[];
  /** The delivery fee the shop's shipping settings give this cart. */
  baseDeliveryFee: number;
  governorate?: GovernorateCode | null;
  now: Date;
}

const isPriceReward = (r: OfferReward): r is Extract<OfferReward, { kind: "percent" | "amount" | "fixed_price" }> =>
  r.kind === "percent" || r.kind === "amount" || r.kind === "fixed_price";

/** Is the offer on and inside its dates at `now`? */
export function offerIsLive(offer: Pick<OfferRule, "isActive" | "startsAt" | "endsAt">, now: Date): "live" | "off" | "dates" {
  if (!offer.isActive) return "off";
  const t = now.getTime();
  const start = offer.startsAt ? Date.parse(offer.startsAt) : null;
  const end = offer.endsAt ? Date.parse(offer.endsAt) : null;
  // A date that does not parse closes the offer rather than opening it.
  if (start !== null && !(start <= t)) return "dates";
  if (end !== null && !(t < end)) return "dates";
  return "live";
}

/** The products an offer's scope names; null = every product. */
function scopeProducts(scope: OfferScope, groups: ReadonlyMap<string, OfferGroup>): ReadonlySet<string> | null {
  if (scope.kind === "store") return null;
  if (scope.kind === "products") return new Set(scope.productIds);
  return new Set(groups.get(scope.groupId)?.productIds ?? []);
}

/** The unit price a price reward gives, or null when it is no saving. */
export function offerUnitPrice(reward: OfferReward, unitPrice: number): number | null {
  if (!isPriceReward(reward) || !Number.isFinite(reward.value) || reward.value <= 0) return null;
  const raw =
    reward.kind === "percent"
      ? unitPrice * (1 - Math.min(reward.value, 100) / 100)
      : reward.kind === "amount"
        ? unitPrice - reward.value
        : reward.value;
  const stepped = Math.floor(raw / OFFER_PRICE_STEP_IQD) * OFFER_PRICE_STEP_IQD;
  // Never a free or negative unit, and never a price rise.
  return stepped > 0 && stepped < unitPrice ? stepped : null;
}

function conditionHolds(condition: OfferCondition, touched: readonly OfferCartLine[], cart: OfferCart): boolean {
  const subtotal = touched.reduce((sum, l) => sum + l.unitPrice * l.quantity, 0);
  const pieces = touched.reduce((sum, l) => sum + l.quantity, 0);
  if (condition.minSubtotalIqd && subtotal < condition.minSubtotalIqd) return false;
  if (condition.minPieces && pieces < condition.minPieces) return false;
  const govs = condition.governorates;
  if (govs && govs.length > 0 && !(cart.governorate && govs.includes(cart.governorate))) return false;
  return true;
}

/** Price the cart with exactly these offers, all allowed to combine. */
function priceWith(
  offers: readonly OfferRule[],
  groups: ReadonlyMap<string, OfferGroup>,
  cart: OfferCart,
): OfferOutcome {
  const lines = cart.lines.map((l) => ({ unitPrice: l.unitPrice, offerId: null as string | null }));
  const skipped: OfferOutcome["skipped"] = [];
  const baseFee = Math.max(0, Math.round(cart.baseDeliveryFee));
  let deliveryFee = baseFee;
  let deliveryOfferId: string | null = null;
  const offered = new Set<string>();

  for (const offer of offers) {
    const live = offerIsLive(offer, cart.now);
    if (live !== "live") {
      skipped.push({ offerId: offer.id, reason: live });
      continue;
    }
    const products = scopeProducts(offer.scope, groups);
    const touchedIdx = cart.lines.flatMap((l, idx) => (l.quantity > 0 && (!products || products.has(l.productId)) ? [idx] : []));
    if (touchedIdx.length === 0) {
      skipped.push({ offerId: offer.id, reason: "scope" });
      continue;
    }
    if (!conditionHolds(offer.condition, touchedIdx.map((i) => cart.lines[i]), cart)) {
      skipped.push({ offerId: offer.id, reason: "condition" });
      continue;
    }
    offered.add(offer.id);
    if (isPriceReward(offer.reward)) {
      for (const i of touchedIdx) {
        const price = offerUnitPrice(offer.reward, cart.lines[i].unitPrice);
        if (price !== null && price < lines[i].unitPrice) lines[i] = { unitPrice: price, offerId: offer.id };
      }
    } else {
      const fee = offer.reward.kind === "free_delivery" ? 0 : Math.max(0, Math.round(offer.reward.value));
      if (Number.isFinite(fee) && fee < deliveryFee) {
        deliveryFee = fee;
        deliveryOfferId = offer.id;
      }
    }
  }

  const applied = new Set<string>(lines.flatMap((l) => (l.offerId ? [l.offerId] : [])));
  if (deliveryOfferId) applied.add(deliveryOfferId);
  for (const id of offered) if (!applied.has(id)) skipped.push({ offerId: id, reason: "beaten" });
  const goodsSaved = cart.lines.reduce((sum, l, i) => sum + (l.unitPrice - lines[i].unitPrice) * l.quantity, 0);
  return {
    lines,
    deliveryFee,
    deliveryOfferId,
    saved: goodsSaved + (baseFee - deliveryFee),
    appliedOfferIds: [...applied],
    skipped,
  };
}

/**
 * Price a cart against a shop's offers. Offers are read in the order given;
 * on an exact tie the earlier one keeps the line, so callers pass them in a
 * stable order (oldest first).
 */
export function evaluateOffers(
  offers: readonly OfferRule[],
  groups: readonly OfferGroup[],
  cart: OfferCart,
): OfferOutcome {
  const groupMap = new Map(groups.map((g) => [g.id, g]));
  const combining = offers.filter((o) => o.combines);
  const alone = offers.filter((o) => !o.combines);
  let best = priceWith(combining, groupMap, cart);
  let bestAlone: string | null = null;
  for (const offer of alone) {
    const outcome = priceWith([offer], groupMap, cart);
    if (outcome.saved > best.saved) {
      best = outcome;
      bestAlone = offer.id;
    }
  }
  // Say why every offer left out of the winning set did not apply.
  const named = new Set([...best.appliedOfferIds, ...best.skipped.map((s) => s.offerId)]);
  const others = bestAlone ? offers.filter((o) => o.id !== bestAlone) : alone;
  const extra: OfferOutcome["skipped"] = [];
  for (const offer of others) {
    if (named.has(offer.id)) continue;
    const solo = priceWith([offer], groupMap, cart);
    extra.push(solo.appliedOfferIds.length > 0 ? { offerId: offer.id, reason: "not_combined" } : solo.skipped[0]);
  }
  return { ...best, skipped: [...best.skipped, ...extra] };
}

/**
 * The price a product page shows for one unit: the lowest price among the
 * offers that need nothing from the cart (no minimum, no governorate). An
 * offer with a condition is shown as a promise, not as the product's price.
 */
export function offerShownPrice(
  productId: string,
  unitPrice: number,
  offers: readonly OfferRule[],
  groups: readonly OfferGroup[],
  now: Date,
): { unitPrice: number; offerId: string | null } {
  const plain = offers.filter(
    (o) =>
      isPriceReward(o.reward) &&
      !o.condition.minSubtotalIqd &&
      !(o.condition.minPieces && o.condition.minPieces > 1) &&
      !(o.condition.governorates && o.condition.governorates.length > 0),
  );
  const outcome = evaluateOffers(plain, groups, {
    lines: [{ productId, unitPrice, quantity: 1 }],
    baseDeliveryFee: 0,
    now,
  });
  return outcome.lines[0];
}
