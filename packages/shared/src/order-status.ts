// =====================================================================
// Order status → what the shopper is told
// =====================================================================
// A COD order goes: it arrives, the shop gets in touch to confirm it (its
// WhatsApp bot when the shop turned auto-send on, else a call), the
// customer confirms, ops confirm, the courier delivers, cash at the door.
// The tracker's job is to tell the customer where they are in THAT flow
// and what to do next — not to leak the 13 internal statuses ops use.
//
// Two layers, on purpose:
//   - `stageForStatus` maps internal status → customer-facing stage. The
//     public lookup RPC performs the same mapping in SQL; a test pins the
//     two tables together so they cannot drift. `stageForReturn` is the map
//     for a return order, where the courier comes to take and not to bring.
//   - `resolveNarrative` merges the merchant's edits over the shipped
//     defaults, per stage, fills `{contact}` with the tenant's number and
//     offers the button through a channel the store has.
//
// A status names no channel: `contacted` is set by the WhatsApp bot when it
// sends AND by staff by hand after a call, and the 48h job moves a
// bot-messaged order on to no_response with nobody having called. So the
// shipped lines name WhatsApp only for an order whose confirmation the
// platform's send log shows went out (`TrackerChannels.confirmationSent`,
// the fact the thank-you call card reads too).
// =====================================================================

import type { DoorCash } from "./order-money";
import type {
  CustomerOrderStage,
  I18nString,
  LocaleCode,
  OrderStatusNarrative,
} from "./types/store-config-v2";
import { resolveI18n } from "./types/store-config-v2";

export const CUSTOMER_ORDER_STAGES: readonly CustomerOrderStage[] = [
  "placed",
  "awaiting_confirmation",
  "confirmed",
  "shipped",
  "delivered",
  "no_response",
  "on_hold",
  "cancelled",
  "returning",
  "pickup",
  "refunded",
];

/**
 * Internal status → customer stage. Every status observed in production is
 * listed explicitly; anything unknown falls to "placed", the least
 * committal stage, rather than to an error the shopper cannot act on.
 */
export const STATUS_TO_STAGE: Readonly<Record<string, CustomerOrderStage>> = {
  new: "placed",
  pending_checkout: "placed",
  contacted: "awaiting_confirmation",
  confirmed: "confirmed",
  in_transit: "shipped",
  delivered: "delivered",
  completed: "delivered",
  no_response: "no_response",
  suspended: "on_hold",
  cancelled: "cancelled",
  rejected: "cancelled",
  return_pending: "returning",
  refund_delivered: "refunded",
};

export function stageForStatus(status: string | null | undefined): CustomerOrderStage {
  return STATUS_TO_STAGE[(status ?? "").trim()] ?? "placed";
}

/**
 * The same for a return order (`is_return`), whose statuses mean something
 * else (./refund-words): waiting, confirmed or on its way, the courier comes
 * to take the piece, and done means the money went back. One the courier
 * could not complete needs the customer, as an unanswered call does.
 */
export function stageForReturn(status: string | null | undefined): CustomerOrderStage {
  switch ((status ?? "").trim()) {
    case "refund_delivered":
    case "delivered":
    case "completed":
      return "refunded";
    case "rejected":
    case "refund_failed":
    case "no_response":
      return "no_response";
    case "suspended":
      return "on_hold";
    case "cancelled":
      return "cancelled";
    default:
      return "pickup";
  }
}

const STAGE_SET: ReadonlySet<string> = new Set(CUSTOMER_ORDER_STAGES);

/**
 * Accept a value that is EITHER an internal status OR already a stage —
 * the lookup RPC's `stage` column and its legacy `status` buckets are both
 * stage names, while older callers pass raw statuses. A stage name fed to
 * `stageForStatus` alone would fall through to "placed" — which is how a
 * shipped order once reported itself as merely placed.
 */
export function coerceStage(value: string | null | undefined): CustomerOrderStage {
  const v = (value ?? "").trim();
  return STAGE_SET.has(v) ? (v as CustomerOrderStage) : stageForStatus(v);
}

/** The happy path, in order — drives the timeline. Off-path stages sit outside it. */
export const TIMELINE_STAGES = [
  "placed",
  "awaiting_confirmation",
  "confirmed",
  "shipped",
  "delivered",
] as const satisfies readonly CustomerOrderStage[];

export type TimelineStage = (typeof TIMELINE_STAGES)[number];

/* ─────────────────────────────────────────────────────────────────── */
/* Shipped defaults — Iraqi dialect, naming only channels used         */
/* ─────────────────────────────────────────────────────────────────── */

const say = (ar: string, en: string, ku: string): I18nString => ({ ar, en, ku });

export const DEFAULT_NARRATIVES: Readonly<Record<CustomerOrderStage, Required<Pick<OrderStatusNarrative, "title_i18n" | "body_i18n">> & OrderStatusNarrative>> = {
  // The same promise as the thank-you page: the shop gets in touch on the
  // shopper's number to confirm, by no named channel. Once it has (status
  // `contacted`, by its WhatsApp bot or by a call) the order shows as
  // awaiting_confirmation, which names WhatsApp only when the send log
  // shows the confirmation went out (CONFIRMATION_SENT below).
  placed: {
    title_i18n: say("طلبك وصلنا", "We have your order", "داواکارییەکەتمان پێگەیشت"),
    body_i18n: say(
      "فريقنا راح يتواصل وياك على رقمك حتى يأكد الطلب والعنوان.",
      "Our team will contact you on your number to confirm the order and address.",
      "تیمەکەمان لەسەر ژمارەکەت پەیوەندیت پێوە دەکات بۆ پشتڕاستکردنەوەی داواکاری و ناونیشان.",
    ),
    next_i18n: say(
      "ما تواصلنا وياك بعد؟ اتصل بينا على {contact}.",
      "Haven't heard from us? Call us on {contact}.",
      "هێشتا پەیوەندیمان پێوە نەکردوویت؟ پەیوەندیمان پێوە بکە لەسەر {contact}.",
    ),
    cta: { kind: "phone", label_i18n: say("اتصل بينا", "Call us", "پەیوەندیمان پێوە بکە") },
  },
  awaiting_confirmation: {
    title_i18n: say("ننتظر تأكيدك", "Waiting for your confirmation", "چاوەڕێی پشتڕاستکردنەوەی تۆین"),
    body_i18n: say(
      "تواصلنا وياك على رقمك حتى نأكد الطلب. ردّ علينا حتى نكمل.",
      "We contacted you on your number to confirm the order. Get back to us so we can continue.",
      "لەسەر ژمارەکەت پەیوەندیمان پێوە کردیت بۆ پشتڕاستکردنەوەی داواکاری. وەڵاممان بدەرەوە تا بەردەوام بین.",
    ),
    next_i18n: say(
      "ما وصلك شي منّا؟ تواصل ويانا على {contact}.",
      "Nothing from us? Reach us on {contact}.",
      "هیچت لە ئێمەوە پێنەگەیشت؟ پەیوەندیمان پێوە بکە لەسەر {contact}.",
    ),
    cta: { kind: "whatsapp", label_i18n: say("راسلنا واتساب", "Message us on WhatsApp", "لە واتسئاپ نامەمان بۆ بنێرە") },
  },
  confirmed: {
    title_i18n: say("طلبك مؤكد", "Order confirmed", "داواکارییەکەت پشتڕاستکرایەوە"),
    body_i18n: say(
      "قيد التحضير. راح نسلّمه للمندوب قريباً.",
      "Being prepared. It goes to the courier soon.",
      "ئامادە دەکرێت. بەم زووانە دەیدەینە دەستی گەیەنەر.",
    ),
  },
  shipped: {
    title_i18n: say("طلبك بالطريق", "On its way", "داواکارییەکەت لە ڕێگایە"),
    body_i18n: say(
      "المندوب راح يتصل بيك قبل ما يوصل. خلي الموبايل قريب منك.",
      "The courier will call before arriving. Keep your phone close.",
      "گەیەنەر پێش گەیشتن پەیوەندیت پێوە دەکات. با مۆبایلەکەت لە نزیکت بێت.",
    ),
    next_i18n: say("تدفع نقداً عند الاستلام.", "You pay cash on delivery.", "لە کاتی وەرگرتن بە نەقد پارە دەدەیت."),
  },
  delivered: {
    title_i18n: say("تم التسليم. شكراً!", "Delivered. Thank you!", "گەیەندرا. سوپاس!"),
    body_i18n: say(
      "نتمنى يعجبك. رأيك يهمنا.",
      "We hope you love it. Your opinion matters to us.",
      "هیوادارین بەدڵت بێت. ڕای تۆ بۆ ئێمە گرنگە.",
    ),
    cta: { kind: "review", label_i18n: say("قيّم طلبك", "Rate your order", "داواکارییەکەت هەڵبسەنگێنە") },
  },
  // Moved here by staff after unanswered calls, or by the 48h job after a
  // bot WhatsApp nobody answered: "we couldn't reach you" is true of both.
  no_response: {
    title_i18n: say("ما كدرنا نوصلك", "We couldn't reach you", "نەمانتوانی پەیوەندیت پێوە بکەین"),
    body_i18n: say(
      "طلبك محفوظ. راجعنا حتى نكمله.",
      "Your order is saved. Get back to us so we can complete it.",
      "داواکارییەکەت پارێزراوە. پەیوەندیمان پێوە بکە تا تەواوی بکەین.",
    ),
    cta: { kind: "whatsapp", label_i18n: say("راسلنا واتساب", "Reach us on WhatsApp", "لە واتسئاپ نامەمان بۆ بنێرە") },
  },
  on_hold: {
    title_i18n: say("طلبك موقّف هسه", "Your order is on hold", "داواکارییەکەت ئێستا ڕاگیراوە"),
    body_i18n: say(
      "تواصل ويانا حتى نشوف شنو صار.",
      "Get in touch and we'll sort it out.",
      "پەیوەندیمان پێوە بکە تا بزانین چی ڕوویداوە.",
    ),
    cta: { kind: "whatsapp", label_i18n: say("تواصل ويانا", "Contact us", "پەیوەندیمان پێوە بکە") },
  },
  cancelled: {
    title_i18n: say("تم إلغاء الطلب", "Order cancelled", "داواکارییەکە هەڵوەشێنرایەوە"),
    body_i18n: say(
      "إذا كان بالغلط أو تريد تعيده، احنا هنا.",
      "If that was a mistake or you'd like to reorder, we're here.",
      "ئەگەر بە هەڵە بووە یان دەتەوێت دووبارە داوای بکەیت، ئێمە لێرەین.",
    ),
    cta: { kind: "reorder", label_i18n: say("اطلب من جديد", "Order again", "دووبارە داوا بکە") },
  },
  returning: {
    title_i18n: say("الطلب راجع إلنا", "Coming back to us", "داواکارییەکە دەگەڕێتەوە بۆ لامان"),
    body_i18n: say(
      "الطلب ما انستلم. إذا بعدك تريده، راجعنا ونرتّب توصيل ثاني.",
      "It wasn't received. If you still want it, get back to us and we'll arrange another delivery.",
      "داواکارییەکە وەرنەگیرا. ئەگەر هێشتا دەتەوێت، پەیوەندیمان پێوە بکە تا گەیاندنێکی تر ڕێکبخەین.",
    ),
    cta: { kind: "whatsapp", label_i18n: say("أريد توصيل ثاني", "Redeliver, please", "گەیاندنێکی ترم دەوێت") },
  },
  pickup: {
    title_i18n: say("المندوب جاي ياخذ الإرجاع", "We're coming to collect your return", "گەیەنەر دێت بۆ وەرگرتنەوەی بەرهەمەکە"),
    body_i18n: say(
      "راح يتصل بيك قبل ما يوصل. جهّز اللي تريد ترجّعه، وخلي الموبايل قريب منك.",
      "The courier will call before arriving. Have what you're returning ready, and keep your phone close.",
      "گەیەنەر پێش گەیشتن پەیوەندیت پێوە دەکات. ئەوەی دەیگەڕێنیتەوە ئامادەی بکە و با مۆبایلەکەت لە نزیکت بێت.",
    ),
    next_i18n: say(
      "من ياخذه يسلّمك فلوس الإرجاع نقداً.",
      "The courier hands you your refund in cash when collecting it.",
      "کاتێک وەریدەگرێتەوە، پارەی گەڕاندنەوەکە بە نەقد پێت دەدات.",
    ),
    cta: { kind: "whatsapp", label_i18n: say("راسلنا واتساب", "Message us on WhatsApp", "لە واتسئاپ نامەمان بۆ بنێرە") },
  },
  refunded: {
    title_i18n: say("تم إرجاع المبلغ", "Refund completed", "پارەکە گەڕێنرایەوە"),
    body_i18n: say("شكراً لصبرك.", "Thank you for your patience.", "سوپاس بۆ ئارامگرتنت."),
  },
};

/** awaiting_confirmation for an order whose WhatsApp confirmation the
 *  platform's send log shows went out: it says so, and offers to confirm on
 *  WhatsApp. Over DEFAULT_NARRATIVES, under the merchant's own lines. */
const CONFIRMATION_SENT: Pick<OrderStatusNarrative, "body_i18n" | "next_i18n" | "cta"> = {
  body_i18n: say(
    "دزينالك رسالة على واتساب. أكّد الطلب حتى نكمل.",
    "We sent you a WhatsApp message. Confirm the order so we can continue.",
    "لە واتسئاپ نامەیەکمان بۆ ناردیت. داواکارییەکە پشتڕاست بکەرەوە تا بەردەوام بین.",
  ),
  next_i18n: say(
    "ما لكيت الرسالة؟ تواصل ويانا على {contact}.",
    "Can't find the message? Reach us on {contact}.",
    "نامەکەت نەدۆزییەوە؟ پەیوەندیمان پێوە بکە لەسەر {contact}.",
  ),
  cta: { kind: "whatsapp", label_i18n: say("أكّد على واتساب", "Confirm on WhatsApp", "لە واتسئاپ پشتڕاستی بکەرەوە") },
};

/** The stages whose default last line is about cash at the door, and which
 *  way that cash goes. An order already paid, or a gift its sender pays for,
 *  has none and reads no such line. */
export const CASH_LINE: Partial<Record<CustomerOrderStage, DoorCash>> = { shipped: "collect", pickup: "pay" };

/** The default lines that are true of this order. */
function defaultLines(stage: CustomerOrderStage, { confirmationSent, doorCash }: TrackerChannels): OrderStatusNarrative {
  const lines = DEFAULT_NARRATIVES[stage];
  if (stage === "awaiting_confirmation" && confirmationSent) return { ...lines, ...CONFIRMATION_SENT };
  const cash = CASH_LINE[stage];
  return cash && cash !== doorCash ? { ...lines, next_i18n: undefined } : lines;
}

type NarrativeCta = NonNullable<OrderStatusNarrative["cta"]>;

/** A shipped WhatsApp button in a store without WhatsApp: the same ask, as
 *  a call to the store's number. */
const CALL_US_CTA: NarrativeCta = { kind: "phone", label_i18n: say("اتصل بينا", "Call us", "پەیوەندیمان پێوە بکە") };

/* ─────────────────────────────────────────────────────────────────── */
/* Resolution                                                           */
/* ─────────────────────────────────────────────────────────────────── */

export interface ResolvedNarrative {
  stage: CustomerOrderStage;
  title: string;
  body: string;
  next: string | null;
  cta: { kind: NarrativeCta["kind"]; label: string; value: string | null } | null;
  /** Index into TIMELINE_STAGES, or -1 when the stage is off the happy path. */
  timeline_index: number;
}

/** How a shopper can reach this store about this order, what the shop
 *  already did, and what the courier does with cash. */
export interface TrackerChannels {
  /** The number the shop confirms orders from (resolveTrackerContact): it
   *  fills `{contact}` and a phone button dials it. */
  call: string | null;
  /** The shop's WhatsApp number (resolveTenantWhatsapp), for a WhatsApp
   *  button. */
  whatsapp: string | null;
  /** True once the platform logged this order's WhatsApp confirmation as
   *  sent. False when it was not, or when that is not known. */
  confirmationSent: boolean;
  /** Which way the cash goes at the door (order-money's rule). */
  doorCash: DoorCash;
}

/** Substitute `{contact}`; drop the sentence entirely when no number exists. */
function fillContact(text: string, contact: string | null): string | null {
  if (!text.includes("{contact}")) return text;
  return contact ? text.replaceAll("{contact}", contact) : null;
}

/**
 * The button, through a channel the store has. A WhatsApp or phone button
 * with no number behind it is a dead button and is dropped. The shipped
 * WhatsApp button asks the shopper to get back to the shop, so a store
 * without WhatsApp rings instead; a merchant's own WhatsApp button keeps its
 * words, so it is dropped rather than put on a call.
 */
function reachableCta(cta: NarrativeCta | null, own: boolean, channels: TrackerChannels): NarrativeCta | null {
  if (!cta) return null;
  if (cta.kind === "whatsapp" && !channels.whatsapp) return !own && channels.call ? CALL_US_CTA : null;
  if (cta.kind === "phone" && !channels.call) return null;
  return cta;
}

/**
 * The merchant's copy for a stage, over the shipped defaults, with the
 * tenant's contact number filled in. A line that needs a number the tenant
 * has not set is dropped rather than rendered with a hole, and the button
 * goes through a channel the store has.
 */
export function resolveNarrative(
  stage: CustomerOrderStage,
  locale: LocaleCode,
  overrides: Partial<Record<CustomerOrderStage, OrderStatusNarrative>> | null | undefined,
  channels: TrackerChannels,
  /** How the shop says the shipped lines (./voice); a merchant's stay as written. */
  voice: (line: string) => string = (line) => line,
): ResolvedNarrative {
  const base = defaultLines(stage, channels);
  const own = overrides?.[stage] ?? {};
  const contact = channels.call;
  // Precedence: the merchant's line IN THIS LOCALE, then the shipped default
  // in this locale, then whatever the fallback chain finds. Consulting the
  // override first through resolveI18n's cross-locale fallback would push a
  // merchant's Arabic-only edit onto English visitors when a proper English
  // default exists — wrong language beats no line, but a right-language
  // default beats both.
  const direct = (s: I18nString | undefined): string => (s?.[locale] ?? "").trim();
  const pick = (k: "title_i18n" | "body_i18n" | "next_i18n"): string =>
    direct(own[k]) || voice(resolveI18n(base[k], locale)) || resolveI18n(own[k], locale);

  const title = fillContact(pick("title_i18n"), contact) ?? "";
  const body = fillContact(pick("body_i18n"), contact) ?? "";
  const nextText = own.next_i18n || base.next_i18n ? pick("next_i18n") : "";
  const next = nextText ? fillContact(nextText, contact) : null;

  const ctaSrc = reachableCta(own.cta ?? base.cta ?? null, own.cta !== undefined, channels);
  const cta = ctaSrc
    ? {
        kind: ctaSrc.kind,
        label: own.cta?.label_i18n ? resolveI18n(ctaSrc.label_i18n, locale) : voice(resolveI18n(ctaSrc.label_i18n ?? base.cta?.label_i18n, locale)),
        value: ctaSrc.value ?? null,
      }
    : null;

  return {
    stage,
    title,
    body,
    next: next && next.trim() ? next : null,
    cta,
    timeline_index: (TIMELINE_STAGES as readonly CustomerOrderStage[]).indexOf(stage),
  };
}
