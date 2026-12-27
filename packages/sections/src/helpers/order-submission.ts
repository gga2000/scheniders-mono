// =====================================================================
// order-submission — what the order forms share about sending an order
// =====================================================================
// The key that makes a resend safe, the total the shopper agreed to, and
// the words for what the server refused. checkout_form, pdp_direct_order
// and gift_flow post to the same route, so the rules live once.
// =====================================================================

import { useState } from "react";
import { resolveI18n, type LocaleCode } from "@scheniders/shared";
import { formatPrice } from "./format";
import { NOTES_MAX_LENGTH } from "./order-notes";
import { newPixelEventId } from "./pixels";

/** One submission's identity: the idempotency key the server dedupes on, the
 *  Purchase event_id the browser pixel shares with the server's twin, and
 *  the order they were minted for. */
export interface OrderKey {
  key: string;
  eventId: string;
  content: string;
}

/** A collision-free key. Prefers crypto.randomUUID (available in the
 *  storefront's secure contexts, incl. localhost); falls back to a
 *  timestamp+random string if ever unavailable. */
function newIdempotencyKey(): string {
  const c = globalThis.crypto;
  if (c && typeof c.randomUUID === "function") return c.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}

/** The key to send this order with. The same order keeps its key, so the tap
 *  after a lost answer gets the order already placed. A changed one (another
 *  address, quantity, colour) gets a new key, because the old key would be
 *  answered with the order as it was before the change. `content` is
 *  everything the shopper decides; leave out what they do not (keys, totals,
 *  analytics). */
export function orderKeyFor(previous: OrderKey | null, content: string): OrderKey {
  if (previous && previous.content === content) return previous;
  return { key: newIdempotencyKey(), eventId: newPixelEventId(), content };
}

/** A line the server refused, and why. */
export interface CheckoutIssue {
  product_id: string;
  variant_id: string | null;
  /** Set for a box line: which of the product's box lines it is. */
  line_key?: string;
  reason: "unavailable" | "price_changed" | "invalid_quantity";
  new_price?: number;
}

export interface ChangedTotal {
  total: number;
  deliveryFee: number;
  /** The discount code no longer counts. */
  couponEnded: boolean;
}

/** A refused order's answer. Each field is read on its own and dropped when
 *  it is not what the form expects. */
export interface OrderRefusal {
  /** The server's own line, in Arabic. */
  error?: string;
  issues: CheckoutIssue[];
  /** The order costs more than the button showed; nothing was placed. */
  totalChanged?: ChangedTotal;
  couponRefused?: "used_by_phone" | "used_up";
  /** The points the shopper used are no longer there. */
  pointsRefused: boolean;
  /** The store takes no orders right now. */
  paused: boolean;
  storeWhatsapp?: string;
  /** The field to fix. */
  field?: "notes" | "customer_name";
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function readIssue(v: unknown): CheckoutIssue[] {
  if (!isRecord(v) || typeof v.product_id !== "string") return [];
  if (v.reason !== "unavailable" && v.reason !== "price_changed" && v.reason !== "invalid_quantity") return [];
  return [
    {
      product_id: v.product_id,
      variant_id: typeof v.variant_id === "string" ? v.variant_id : null,
      ...(typeof v.line_key === "string" ? { line_key: v.line_key } : {}),
      reason: v.reason,
      ...(typeof v.new_price === "number" ? { new_price: v.new_price } : {}),
    },
  ];
}

export function readOrderRefusal(data: unknown): OrderRefusal {
  if (!isRecord(data)) return { issues: [], pointsRefused: false, paused: false };
  const refusal: OrderRefusal = {
    issues: Array.isArray(data.issues) ? data.issues.flatMap(readIssue) : [],
    pointsRefused: data.pointsRefused === true,
    paused: data.paused === true,
  };
  if (typeof data.error === "string" && data.error) refusal.error = data.error;
  if (data.couponRefused === "used_by_phone" || data.couponRefused === "used_up") refusal.couponRefused = data.couponRefused;
  if (typeof data.storeWhatsapp === "string" && data.storeWhatsapp) refusal.storeWhatsapp = data.storeWhatsapp;
  if (data.field === "notes" || data.field === "customer_name") refusal.field = data.field;
  const changed = data.totalChanged;
  if (isRecord(changed) && typeof changed.total === "number" && typeof changed.deliveryFee === "number") {
    refusal.totalChanged = {
      total: changed.total,
      deliveryFee: changed.deliveryFee,
      couponEnded: changed.couponEnded === true,
    };
  }
  return refusal;
}

const STRINGS = {
  totalChanged: {
    en: "Your order now comes to {total}, delivery included. Confirm again if that works for you.",
    ar: "صار مجموع طلبك {total} مع التوصيل. أكّد الطلب مرة ثانية إذا يناسبك.",
    ku: "کۆی داواکارییەکەت ئێستا {total}ە لەگەڵ گەیاندن. ئەگەر گونجاوە دووبارە پشتڕاستی بکەرەوە.",
  },
  couponEnded: {
    en: "Your discount code no longer applies. Your order now comes to {total}, delivery included. Confirm again if that works for you.",
    ar: "كود الخصم ما عاد يشتغل. صار مجموع طلبك {total} مع التوصيل. أكّد الطلب مرة ثانية إذا يناسبك.",
    ku: "کۆدی داشکاندنەکەت چیتر کار ناکات. کۆی داواکارییەکەت ئێستا {total}ە لەگەڵ گەیاندن. ئەگەر گونجاوە دووبارە پشتڕاستی بکەرەوە.",
  },
  paused: {
    en: "The store isn't taking new orders right now. Try again later.",
    ar: "المتجر ما يستقبل طلبات جديدة هسه. جرّب مرة ثانية بعدين.",
    ku: "فرۆشگاکە ئێستا داواکاری نوێ وەرناگرێت. دواتر هەوڵ بدەرەوە.",
  },
  pausedWhatsapp: {
    en: "The store isn't taking new orders right now. Message the store on WhatsApp at {number} to finish your order.",
    ar: "المتجر ما يستقبل طلبات جديدة هسه. راسل المتجر على واتساب {number} حتى يكمل طلبك.",
    ku: "فرۆشگاکە ئێستا داواکاری نوێ وەرناگرێت. لە واتسئاپ نامە بۆ {number} بنێرە تاکو داواکارییەکەت تەواو بکرێت.",
  },
  notesTooLong: {
    en: "Your notes are too long. Shorten them to {max} characters or fewer.",
    ar: "الملاحظات طويلة. قصّرها إلى {max} حرف أو أقل.",
    ku: "تێبینییەکانت درێژن. کورتیان بکەرەوە بۆ {max} پیت یان کەمتر.",
  },
  nameMissing: { en: "Write your name.", ar: "اكتب اسمك.", ku: "ناوت بنووسە." },
} as const;

/** The line for a field the shopper must fix. */
export function orderFieldMessage(field: "notes" | "customer_name", locale: LocaleCode): string {
  return field === "notes"
    ? resolveI18n(STRINGS.notesTooLong, locale).replace("{max}", String(NOTES_MAX_LENGTH))
    : resolveI18n(STRINGS.nameMissing, locale);
}

/** What to tell the shopper about a refused order, in the page's language.
 *  Null when the server gave nothing this page can show: its own lines are
 *  Arabic, so an English page falls back to its generic one. Refused lines
 *  (`issues`) are each form's to describe. */
export function refusalMessage(refusal: OrderRefusal, locale: LocaleCode): string | null {
  if (refusal.totalChanged) {
    const { total, couponEnded } = refusal.totalChanged;
    return resolveI18n(couponEnded ? STRINGS.couponEnded : STRINGS.totalChanged, locale).replace("{total}", () => formatPrice(total, locale));
  }
  if (refusal.field) return orderFieldMessage(refusal.field, locale);
  // Arabic shows the server's line: a pause can carry the store's own reason.
  if (refusal.paused && (locale !== "ar" || !refusal.error)) {
    const { storeWhatsapp } = refusal;
    return storeWhatsapp
      ? resolveI18n(STRINGS.pausedWhatsapp, locale).replace("{number}", () => storeWhatsapp)
      : resolveI18n(STRINGS.paused, locale);
  }
  return locale === "en" ? null : (refusal.error ?? null);
}

/** The new total the server answered with, once the shopper has been shown
 *  it. `basis` is what they were ordering then, and `governorate` where to:
 *  change either and the form's own total counts again. The refused order
 *  says itself where it was going, since the address box may have learned
 *  that only at the tap. */
export function useAgreedTotal(basis: string, governorate: string | null): {
  agreed: ChangedTotal | null;
  setAgreed: (changed: ChangedTotal, sentTo: string) => void;
} {
  const [saved, setSaved] = useState<{ basis: string; sentTo: string; changed: ChangedTotal } | null>(null);
  return {
    agreed: saved?.basis === basis && saved.sentTo === governorate ? saved.changed : null,
    setAgreed: (changed, sentTo) => setSaved({ basis, sentTo, changed }),
  };
}
