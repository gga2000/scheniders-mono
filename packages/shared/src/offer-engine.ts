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
  | { kind: "delivery_fee"; value: number }
  /** An amount off the whole order, once. Only an offer opened by a code or
   *  a link has it (`LiveOffers.key`); the cart engine never prices it. */
  | { kind: "order_amount"; value: number };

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
  /** Orders the offer still has room for, when the merchant shows it. */
  left?: number | null;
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

const isDeliveryReward = (r: OfferReward): r is Extract<OfferReward, { kind: "free_delivery" | "delivery_fee" }> =>
  r.kind === "free_delivery" || r.kind === "delivery_fee";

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
    } else if (isDeliveryReward(offer.reward)) {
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
  const plain = offers.filter(isPlainPriceOffer);
  const outcome = evaluateOffers(plain, groups, {
    lines: [{ productId, unitPrice, quantity: 1 }],
    baseDeliveryFee: 0,
    now,
  });
  return outcome.lines[0];
}

// =====================================================================
// The store's side: live offers on the page, and the database row
// =====================================================================

/** The code or link this shopper came with, and the offer it opens. */
export interface OfferKey {
  codeId: string;
  /** As the merchant wrote it: "SARA". */
  code: string;
  /** The creator or partner it belongs to, by the name the store shows. */
  partnerName: string | null;
  /** The offer it opens; null when it only marks who sent the shopper. */
  rule: OfferRule | null;
  group: OfferGroup | null;
  /** Uses left, when the merchant shows it. */
  left: number | null;
}

/** A shop's live offers as the store pages and the checkout carry them. */
export interface LiveOffers {
  rules: OfferRule[];
  groups: OfferGroup[];
  key?: OfferKey | null;
  /** The code this shopper came with, when it no longer works: the store
   *  says so rather than quietly showing the full price. */
  endedCode?: string | null;
  /** The shop has codes a shopper can type, so its pages offer a place to. */
  takesCodes?: boolean;
}

export const NO_LIVE_OFFERS: LiveOffers = { rules: [], groups: [] };

/** The columns of public.offers the store reads (never the loss mark). */
export const OFFER_STORE_COLUMNS =
  "id, scope_kind, group_id, product_ids, min_subtotal_iqd, min_pieces, governorates, reward_kind, reward_value, is_active, combines, starts_at, ends_at, created_at, access, max_orders, show_left";

export interface OfferRow {
  id: string;
  scope_kind: string;
  group_id: string | null;
  product_ids: string[] | null;
  min_subtotal_iqd: number | null;
  min_pieces: number | null;
  governorates: string[] | null;
  reward_kind: string;
  reward_value: number | null;
  is_active: boolean;
  combines: boolean;
  starts_at: string | null;
  ends_at: string | null;
}

/** One database row as an engine rule; null for a row the engine cannot
 *  read (the table's checks make that a bug, so it is dropped, not guessed). */
export function offerRuleFromRow(row: OfferRow): OfferRule | null {
  const scope: OfferScope | null =
    row.scope_kind === "store"
      ? { kind: "store" }
      : row.scope_kind === "group" && row.group_id
        ? { kind: "group", groupId: row.group_id }
        : row.scope_kind === "products" && row.product_ids && row.product_ids.length > 0
          ? { kind: "products", productIds: row.product_ids }
          : null;
  const v = row.reward_value;
  const reward: OfferReward | null =
    row.reward_kind === "free_delivery"
      ? { kind: "free_delivery" }
      : (row.reward_kind === "percent" ||
            row.reward_kind === "amount" ||
            row.reward_kind === "fixed_price" ||
            row.reward_kind === "delivery_fee" ||
            row.reward_kind === "order_amount") &&
          typeof v === "number"
        ? { kind: row.reward_kind, value: v }
        : null;
  if (!scope || !reward) return null;
  return {
    id: row.id,
    scope,
    reward,
    condition: {
      minSubtotalIqd: row.min_subtotal_iqd,
      minPieces: row.min_pieces,
      governorates: (row.governorates ?? []) as GovernorateCode[],
    },
    isActive: row.is_active,
    startsAt: row.starts_at,
    endsAt: row.ends_at,
    combines: row.combines,
  };
}

/** A price offer that needs nothing from the cart: the store shows it as
 *  the product's own price on every page. */
export function isPlainPriceOffer(offer: OfferRule): boolean {
  return (
    isPriceReward(offer.reward) &&
    !offer.condition.minSubtotalIqd &&
    !(offer.condition.minPieces && offer.condition.minPieces > 1) &&
    !(offer.condition.governorates && offer.condition.governorates.length > 0)
  );
}

/** A price offer with a condition (an amount, a piece count, a
 *  governorate): the cart gives it as a discount once the cart meets it. */
export function isBasketPriceOffer(offer: OfferRule): boolean {
  return isPriceReward(offer.reward) && !isPlainPriceOffer(offer);
}

/** A delivery offer (free or cheaper delivery). */
export function isDeliveryOffer(offer: OfferRule): boolean {
  return isDeliveryReward(offer.reward);
}

/** The offer the shopper's code opens, when it is live. An offer every
 *  shopper already gets is not given twice: the code only marks the order. */
export function keyRule(live: LiveOffers | null | undefined, now: Date): OfferRule | null {
  const rule = live?.key?.rule;
  if (!rule || offerIsLive(rule, now) !== "live" || live.rules.some((r) => r.id === rule.id)) return null;
  return rule;
}

/** The shop's groups, with the one the code's offer names. */
function groupsOf(live: LiveOffers | null | undefined): readonly OfferGroup[] {
  const groups = live?.groups ?? [];
  const extra = live?.key?.group;
  return extra && !groups.some((g) => g.id === extra.id) ? [...groups, extra] : groups;
}

/**
 * The delivery fee a cart pays after the shop's delivery offers. The lines
 * are at the price the shopper pays (offer prices already in), so "free
 * delivery from 50,000" means 50,000 the shopper actually pays. Never above
 * `baseFee`. `offerId` names the offer that set the fee, null when none did.
 */
export function offerDeliveryFee(
  baseFee: number,
  live: LiveOffers | null | undefined,
  lines: readonly OfferCartLine[],
  governorate: GovernorateCode | null | undefined,
  now: Date,
): { fee: number; offerId: string | null } {
  const key = keyRule(live, now);
  const delivery = [...(live?.rules ?? []), ...(key ? [key] : [])].filter(isDeliveryOffer);
  if (delivery.length === 0 || baseFee <= 0) return { fee: Math.max(0, Math.round(baseFee)), offerId: null };
  const outcome = evaluateOffers(delivery, groupsOf(live), {
    lines,
    baseDeliveryFee: baseFee,
    governorate: governorate ?? null,
    now,
  });
  return { fee: outcome.deliveryFee, offerId: outcome.deliveryOfferId };
}

/** What a cart's conditional price offers take off its goods. */
export interface OfferBasketDiscount {
  /** Whole IQD off the goods; 0 when no offer's condition holds. */
  amount: number;
  /** Each offer that gave part of the amount, and its part. */
  parts: Array<{ offerId: string; saved: number }>;
}

export const NO_BASKET_DISCOUNT: OfferBasketDiscount = { amount: 0, parts: [] };

/**
 * The discount a cart earns from the shop's conditional price offers ("10%
 * off from 50,000", "each at 20,000 from 2 pieces", "5% off in Basra").
 *
 * The lines are at the price the shopper sees in the cart (plain offers and
 * quantity breaks already in, gift wrap left out), and the condition is
 * measured on them, as a delivery offer's is. Each touched line is priced by
 * the offer's reward and the difference is the discount, so the cart shows
 * one discount row and the checkout charges the same number.
 *
 * A line whose product already sells at a plain offer price keeps that
 * price: it counts toward the condition, but no second offer comes off the
 * same piece.
 *
 * The offer a shopper's code opens is given here too, whatever its
 * condition: a product's own price is the same for everyone, so a code's
 * saving is always its own row. Per piece it competes like any other offer
 * (the lowest price wins); an amount off the whole order is one sum, and the
 * shopper gets it or the other offers' discount, whichever is more.
 *
 * Pure: the cart, the order form and the checkout server all
 * call this with the same lines and get the same answer.
 */
export function offerBasketDiscount(
  live: LiveOffers | null | undefined,
  lines: readonly OfferCartLine[],
  governorate: GovernorateCode | null | undefined,
  now: Date,
): OfferBasketDiscount {
  const rules = live?.rules ?? [];
  const key = keyRule(live, now);
  const basket = [...rules.filter(isBasketPriceOffer), ...(key && isPriceReward(key.reward) ? [key] : [])];
  const orderAmount = key?.reward.kind === "order_amount" ? { rule: key, value: key.reward.value } : null;
  if ((basket.length === 0 && !orderAmount) || lines.length === 0) return NO_BASKET_DISCOUNT;
  const groups = groupsOf(live);
  const groupMap = new Map(groups.map((g) => [g.id, g]));
  const plainScopes = rules
    .filter((r) => isPlainPriceOffer(r) && offerIsLive(r, now) === "live")
    .map((r) => scopeProducts(r.scope, groupMap));
  const hasOfferPrice = (productId: string): boolean => plainScopes.some((s) => s === null || s.has(productId));
  const outcome = evaluateOffers(basket, groups, { lines, baseDeliveryFee: 0, governorate: governorate ?? null, now });
  const byOffer = new Map<string, number>();
  lines.forEach((l, i) => {
    const priced = outcome.lines[i];
    if (!priced?.offerId || hasOfferPrice(l.productId)) return;
    const saved = (l.unitPrice - priced.unitPrice) * l.quantity;
    if (saved > 0) byOffer.set(priced.offerId, (byOffer.get(priced.offerId) ?? 0) + saved);
  });
  const parts = [...byOffer].map(([offerId, saved]) => ({ offerId, saved }));
  const best: OfferBasketDiscount = { amount: parts.reduce((sum, p) => sum + p.saved, 0), parts };
  if (!orderAmount) return best;

  const products = scopeProducts(orderAmount.rule.scope, groupMap);
  const touched = lines.filter((l) => l.quantity > 0 && (!products || products.has(l.productId)));
  const cart: OfferCart = { lines, baseDeliveryFee: 0, governorate: governorate ?? null, now };
  if (touched.length === 0 || !conditionHolds(orderAmount.rule.condition, touched, cart)) return best;
  const open = touched.filter((l) => !hasOfferPrice(l.productId)).reduce((sum, l) => sum + l.unitPrice * l.quantity, 0);
  const off = Math.min(Math.round(orderAmount.value), open);
  return off > 0 && off >= best.amount ? { amount: off, parts: [{ offerId: orderAmount.rule.id, saved: off }] } : best;
}

/** A product's prices with the shop's plain price offers in: the shown
 *  price and, when an offer lowered it, the old price kept as the struck
 *  "was" price (the higher of the two, so a merchant's own "was" price is
 *  never lost). Variants are priced by the same offers. */
export function withOfferPrice<
  P extends {
    id: string;
    price: number;
    compare_at_price?: number | null;
    variants?: Array<{ price: number; compare_at_price?: number | null }>;
    variant_summary?: Array<{ price?: number }>;
  },
>(product: P, live: LiveOffers | null | undefined, now: Date): P {
  const plain = (live?.rules ?? []).filter(isPlainPriceOffer);
  if (plain.length === 0) return product;
  const groups = live?.groups ?? [];
  const priceOf = (unit: number): number => offerShownPrice(product.id, unit, plain, groups, now).unitPrice;
  const price = priceOf(product.price);
  const variants = product.variants?.map((v) => {
    const p = priceOf(v.price);
    return p < v.price ? { ...v, price: p, compare_at_price: Math.max(v.compare_at_price ?? 0, v.price) } : v;
  });
  const variant_summary = product.variant_summary?.map((v) =>
    typeof v.price === "number" ? { ...v, price: priceOf(v.price) } : v,
  );
  const changed =
    price < product.price ||
    variants?.some((v, i) => v !== product.variants?.[i]) ||
    variant_summary?.some((v, i) => v.price !== product.variant_summary?.[i]?.price);
  if (!changed) return product;
  return {
    ...product,
    price,
    compare_at_price: price < product.price ? Math.max(product.compare_at_price ?? 0, product.price) : product.compare_at_price,
    ...(variants ? { variants } : {}),
    ...(variant_summary ? { variant_summary } : {}),
  };
}
