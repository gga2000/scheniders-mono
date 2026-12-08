// =====================================================================
// Offers: the rules every offer follows, on every surface
// =====================================================================
// A shop's offers come from two tables: the add-on box in the order form
// (product_order_bumps, source "bump") and the one-tap offer after the order
// with its optional last chance (post_purchase_offers, source "deal"). Staff
// can also add either one while confirming an order (the confirm helper).
// What they share lives here: which plans have offers, how an order line
// says it came from an offer, the one-add-on-per-order rule, and the
// numbers the Offers page shows.
// =====================================================================

import { isPlanKey, type PlanKey } from "./plans";

// ── Plans ─────────────────────────────────────────────────────────────

/** Offers belong to the 25,000 plans and up. Enterprise and internal shops
 *  get everything; the 9,000 plan gets none. Trials run on growth. Same
 *  list as public.tenant_offers_allowed(). */
export const OFFER_PLANS: readonly PlanKey[] = ["growth", "professional", "enterprise", "internal"];

export function offersAllowed(plan: string | null | undefined): boolean {
  return isPlanKey(plan) && OFFER_PLANS.includes(plan);
}

// ── Where an offer was taken ──────────────────────────────────────────

export type OfferSource = "deal" | "bump";
export type OfferPlacement = "form" | "after_order" | "last_chance" | "confirm_helper";

export const OFFER_PLACEMENTS: readonly OfferPlacement[] = ["form", "after_order", "last_chance", "confirm_helper"];

/** The mark an offer line carries on the order (`items[].offer`). A type,
 *  not an interface, so it stays assignable to the order's JSON items. */
export type OfferLineMark = {
  source: OfferSource;
  /** post_purchase_offers.id or product_order_bumps.id */
  id: string;
  placement: OfferPlacement;
  /** The offer's name when it was taken (deals), for the order window. */
  name?: string | null;
};

/** The after-order clock choices on the Offers page, in minutes. */
/** An offer's dates (post_purchase_offers / product_order_bumps
 *  starts_at, ends_at); null = open on that side. */
export interface OfferDates {
  starts_at?: string | null;
  ends_at?: string | null;
}

/** True while `now` is inside an offer's dates. The database's
 *  offer_in_dates holds the same rule for the confirm helper. */
export function offerInDates(row: OfferDates, now: number = Date.now()): boolean {
  const start = row.starts_at ? Date.parse(row.starts_at) : null;
  const end = row.ends_at ? Date.parse(row.ends_at) : null;
  if (start !== null && !(start <= now)) return false;
  if (end !== null && !(end > now)) return false;
  return true;
}

export const OFFER_WINDOW_CHOICES = [5, 10, 15] as const;

/** Old marks: lines appended after the order before offers were named. */
const LEGACY_ADDED_AFTER_ORDER = new Set(["post_purchase_deal", "post_purchase_bump", "confirm_helper"]);

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

/** The offer mark on one order line, or null for a plain line. */
export function offerMarkOf(line: unknown): OfferLineMark | null {
  if (!isRecord(line) || !isRecord(line.offer)) return null;
  const { source, id, placement, name } = line.offer;
  if (source !== "deal" && source !== "bump") return null;
  if (typeof id !== "string" || !id) return null;
  if (typeof placement !== "string" || !(OFFER_PLACEMENTS as readonly string[]).includes(placement)) return null;
  return { source, id, placement: placement as OfferPlacement, name: typeof name === "string" ? name : null };
}

/** True when a line came from any offer: marked, or appended after the
 *  order (the older mark). */
export function isOfferLine(line: unknown): boolean {
  if (offerMarkOf(line)) return true;
  return isRecord(line) && typeof line.added_after_order === "string" && LEGACY_ADDED_AFTER_ORDER.has(line.added_after_order);
}

/** One add-on per order, whatever the source: once a line came from an
 *  offer, nothing more is offered or added. */
export function hasOfferLine(items: unknown): boolean {
  return Array.isArray(items) && items.some(isOfferLine);
}

// ── Money ─────────────────────────────────────────────────────────────

/** What each unit sold at `price` loses against `cost` (a positive number),
 *  or 0 when it does not lose. Null when the cost is not on file (0 counts
 *  as not on file, as everywhere in Fermi). */
export function offerLossPerUnit(price: number, cost: number | null | undefined): number | null {
  if (cost == null || !Number.isFinite(cost) || cost <= 0) return null;
  return Math.max(0, Math.round(cost) - Math.round(price));
}

/** What one delivered unit earns at `price`, or null with no cost on file. */
export function offerProfitPerUnit(price: number, cost: number | null | undefined): number | null {
  if (cost == null || !Number.isFinite(cost) || cost <= 0) return null;
  return Math.round(price) - Math.round(cost);
}

// ── Refusal watch ─────────────────────────────────────────────────────

/** Orders delivered or sent back, and how many came back. */
export interface ClosedOrders {
  closed: number;
  returned: number;
}

/** At least this many closed orders with the offer before it is judged. */
export const REFUSAL_WATCH_MIN_ORDERS = 20;
/** Warn when offer orders come back this many times as often. */
export const REFUSAL_WATCH_RATIO = 1.5;

/**
 * True when orders that took this offer come back clearly more often than
 * the shop's orders without any offer, over the same days: at least 20 of
 * them closed, and a return rate 1.5 times the others' or more.
 */
export function refusalWatch(offer: ClosedOrders, others: ClosedOrders): boolean {
  if (offer.closed < REFUSAL_WATCH_MIN_ORDERS || offer.returned <= 0) return false;
  if (others.closed <= 0) return false;
  // Cross-multiplied, so 15% against 10% is exactly 1.5 times.
  return offer.returned * others.closed >= REFUSAL_WATCH_RATIO * others.returned * offer.closed;
}

// ── After-order copy ──────────────────────────────────────────────────

/** The words a merchant may set per after-order offer (offer row `copy`). */
export const DEAL_COPY_KEYS = [
  "badge_i18n",
  "eyebrow_i18n",
  "headline_i18n",
  "store_price_label_i18n",
  "hook_title_i18n",
  "accept_label_i18n",
  "last_sub_i18n",
] as const;
export type DealCopyKey = (typeof DEAL_COPY_KEYS)[number];
export type DealCopyOverrides = Partial<Record<DealCopyKey, Record<string, string>>>;

/** The offer row's `copy` as overrides; anything malformed is dropped. */
export function parseDealCopy(copy: unknown): DealCopyOverrides {
  if (!isRecord(copy)) return {};
  const out: DealCopyOverrides = {};
  for (const key of DEAL_COPY_KEYS) {
    const v = copy[key];
    if (!isRecord(v)) continue;
    const entry: Record<string, string> = {};
    for (const [locale, text] of Object.entries(v)) {
      if (typeof text === "string" && text.trim()) entry[locale] = text;
    }
    if (Object.keys(entry).length > 0) out[key] = entry;
  }
  return out;
}
